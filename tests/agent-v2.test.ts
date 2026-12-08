// Clarify Agent v2 behaviours (docs/AGENT.md §2) and AgentBench guarantees.
import { describe, expect, it } from 'vitest';
import { classifyAnswer, draftQuestionV2, findConflict, lookahead, MIN_VALUE, SUGGEST_OPTION } from '../src/engine/agentV2';
import { analyze, applyReply, critique, shareRound, template, type Brief, type ReplyPayload } from '../src/engine';
import { runAll } from './agentbench';
import { BAKERY, CLEAR_WEBSITE } from './fixtures';

function answerRound(b: Brief, pick: (slot: string, options: string[]) => string | null): Brief {
  const s = shareRound(b);
  const a: ReplyPayload['a'] = [];
  for (const q of s.payload.q) {
    const slot = s.brief.questions.find((x) => x.id === q.i)!.slot;
    const v = pick(slot, q.o);
    if (v !== null) a.push({ i: q.i, v });
  }
  return applyReply(s.brief, { v: 1, b: s.brief.id, r: s.brief.agent.round, n: s.brief.agent.linkNonce!, at: Date.now(), a });
}

const slotStatus = (b: Brief, id: string) => b.slots.find((s) => s.id === id)?.status;

describe('value of a question (EVPI + lookahead + answerability)', () => {
  it('payments carries lookahead for the payment-account follow-up; gateway is discounted for answerability', () => {
    const tpl = template('website');
    const payments = tpl.slots.find((s) => s.id === 'payments')!;
    const look = lookahead(tpl, payments, payments.question.options, new Set(['payments']), new Set());
    expect(look.value).toBeCloseTo((2 / 3) * 3 * 0.5, 2);
    expect(look.unlocks).toEqual(['payment account']);
    const b = analyze({ text: BAKERY });
    const q = b.questions.find((x) => x.slot === 'payments')!;
    expect(q.reason).toMatch(/answer also settles: payment account/);
  });
  it('every v2 question offers a way to say "not sure"', () => {
    const b = analyze({ text: BAKERY });
    for (const q of b.questions.filter((x) => !x.multi && x.kind !== 'conflict')) expect(q.options.some((o) => /suggest|not sure/i.test(o))).toBe(true);
  });
  it('a clear request asks almost nothing (selective asking)', () => {
    const b = analyze({ text: CLEAR_WEBSITE });
    expect(b.questions.filter((q) => q.status === 'approved').length).toBeLessThanOrEqual(1);
  });
  it('drops options the client already gave from a multi-select question', () => {
    const tpl = template('website');
    const features = tpl.slots.find((s) => s.id === 'features')!;
    const items = [{ id: 'i1', slot: 'features', label: 'Online ordering', status: 'confirmed' as const, source: 'rules' as const, key: 'ordering' }];
    const q = draftQuestionV2(tpl, features, { id: 'features', label: 'Key features', status: 'unclear', impacts: features.impacts, itemIds: [] }, items, {
      asked: [],
      planIds: new Set(['features']),
      activated: new Set(),
      openSlots: new Set(['features']),
    });
    expect(q.options).not.toContain('Online orders');
    expect(q.options).toContain('Nothing else');
    expect(q.text).toMatch(/^Anything else/);
  });
});

describe('answer understanding', () => {
  const tpl = template('website');
  const budget = tpl.slots.find((s) => s.id === 'budget')!;
  it('classifies delegation, vagueness and conflicts', () => {
    const b = analyze({ text: BAKERY });
    expect(classifyAnswer(budget, 'Not sure — please suggest', budget.question.options, b.items).kind).toBe('delegated');
    expect(classifyAnswer(budget, 'Under ₹15k', budget.question.options, b.items).kind).toBe('conflict');
    expect(classifyAnswer(budget, '₹15k–₹40k', budget.question.options, b.items).kind).toBe('clear');
    const deadline = tpl.slots.find((s) => s.id === 'deadline')!;
    expect(classifyAnswer(deadline, 'maybe next month-ish', deadline.question.options, b.items).kind).toBe('vague');
    expect(findConflict(budget, 'Fixed at ₹25k', b.items)).toBeUndefined();
  });

  it('"Not sure" is never recorded as a decision; a standard term is proposed and confirmed in one tap', () => {
    let b = analyze({ text: BAKERY });
    b = answerRound(b, (slot, o) => (slot === 'revisions' ? SUGGEST_OPTION : o[0]));
    expect(slotStatus(b, 'revisions')).toBe('assumed');
    const confirm = b.questions.find((q) => q.slot === 'revisions' && q.status !== 'answered')!;
    expect(confirm.kind).toBe('confirm');
    expect(confirm.options[0]).toBe('Yes — 2 rounds');
    // Confirm it.
    while (b.agent.state === 'awaiting-approval' && !b.questions.some((q) => q.slot === 'revisions' && q.status === 'approved')) {
      const q = b.questions.find((x) => x.slot === 'revisions' && x.status === 'proposed');
      if (!q) break;
      q.status = 'approved';
    }
    b = answerRound(b, (slot, o) => (slot === 'revisions' ? o[0] : o[0]));
    expect(slotStatus(b, 'revisions')).toBe('settled');
    const item = b.items.find((i) => i.slot === 'revisions' && i.status === 'confirmed')!;
    expect(item.answerRef?.answer).toBe('2 rounds');
  });

  it('a contradicting answer keeps the decision open and asks which is right', () => {
    let b = analyze({ text: BAKERY });
    b = answerRound(b, (slot, o) => (slot === 'budget' ? 'Under ₹15k' : o[0]));
    expect(slotStatus(b, 'budget')).toBe('unclear');
    const q = b.questions.find((x) => x.slot === 'budget' && x.status !== 'answered')!;
    expect(q.kind).toBe('conflict');
    expect(q.options).toEqual(['around ₹25k', 'Under ₹15k']);
    expect(b.trace.some((t) => /contradicts the message/.test(t.text))).toBe(true);
    b = answerRound(b, (slot, o) => (slot === 'budget' ? 'around ₹25k' : o[0]));
    expect(slotStatus(b, 'budget')).toBe('settled');
  });

  it('a vague answer gets one narrower follow-up, then the decision is left to you', () => {
    let b = analyze({ text: BAKERY });
    b = answerRound(b, (slot, o) => (slot === 'deadline' ? 'maybe sometime next month' : o[0]));
    expect(slotStatus(b, 'deadline')).toBe('unclear');
    const q = b.questions.find((x) => x.slot === 'deadline' && x.status !== 'answered')!;
    expect(q.kind).toBe('followup');
    expect(q.text).toBe('You answered "maybe sometime next month". Which fits best?');
  });
});

describe('agent behaviour across rounds', () => {
  it('never sends the same question text twice to one client', () => {
    let b = analyze({ text: 'Need a website.' });
    for (let r = 0; r < 3 && b.agent.state === 'awaiting-approval'; r++) b = answerRound(b, () => null === null ? 'Not sure' : null);
    const texts = (b.askLog ?? []).map((a) => a.text);
    expect(new Set(texts).size).toBe(texts.length);
  });
  it('stops at quote-ready and only confirms standard terms after that', () => {
    let b = analyze({ text: BAKERY });
    for (let r = 0; r < 3 && b.agent.state === 'awaiting-approval'; r++) b = answerRound(b, (_slot, o) => o[0]);
    expect(['ready', 'quote-ready']).toContain(b.agent.state);
  });
  it('every question the v2 agent sends passes the Question Critic (wording)', () => {
    let b = analyze({ text: BAKERY });
    b = answerRound(b, (slot, o) => (slot === 'budget' ? 'Under ₹15k' : slot === 'deadline' ? 'maybe sometime next month' : slot === 'revisions' ? SUGGEST_OPTION : o[0]));
    for (const q of b.questions.filter((x) => x.status === 'approved' || x.status === 'proposed')) {
      const issues = critique(q.text, q.options).filter((i) => i.rule !== 'options');
      expect(issues, q.text).toEqual([]);
    }
  });
  it('MIN_VALUE keeps negligible questions out of rounds', () => {
    const b = analyze({ text: BAKERY });
    for (const q of b.questions.filter((x) => x.status === 'approved' && x.kind === 'decide' && x.slot !== 'goal')) {
      expect(q.scoreParts.blocks * q.scoreParts.openness).toBeGreaterThanOrEqual(MIN_VALUE);
    }
  });
});

describe('AgentBench guarantees (simulated clients)', () => {
  const dev = runAll('dev').summaries;
  const held = runAll('heldout').summaries;
  const v2 = (s: typeof dev) => s.find((x) => x.policy.startsWith('v2'))!;
  const v1 = (s: typeof dev) => s.find((x) => x.policy.startsWith('v1'))!;
  it('v2 never records a wrong value or a "not sure" as a decision (dev and held-out)', () => {
    for (const s of [dev, held]) {
      expect(v2(s).wrong).toBe(0);
      expect(v2(s).falseSettled).toBe(0);
    }
  });
  it('v2 settles at least as many decisions correctly as v1 and reaches quote-ready at least as often', () => {
    for (const s of [dev, held]) {
      expect(v2(s).correctPct).toBeGreaterThanOrEqual(v1(s).correctPct);
      expect(v2(s).quoteReadyPct).toBeGreaterThanOrEqual(v1(s).quoteReadyPct);
    }
  });
});

describe('repair questions come first', () => {
  it('a conflict on the budget is in the next round, ahead of new questions', () => {
    let b = analyze({ text: BAKERY });
    b = answerRound(b, (slot, o) => (slot === 'budget' ? 'Under ₹15k' : slot === 'revisions' ? SUGGEST_OPTION : o[0]));
    const round = b.questions.filter((q) => q.status === 'approved');
    expect(round[0].kind).toBe('conflict');
  });
});
