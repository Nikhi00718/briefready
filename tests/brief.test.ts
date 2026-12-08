// Engine behaviour: review, Quote Lock, Question Critic, ranking, agent loop,
// links, exports, Scope Guard, chat export (FR-4 … FR-32).
import { describe, expect, it } from 'vitest';
import {
  analyze,
  applyAnswers,
  applyReply,
  buildHandoff,
  changeProjectType,
  checkChange,
  checkReply,
  critique,
  decodePayload,
  editItem,
  encodePayload,
  extractPayload,
  mergeAiProposals,
  parseChatExport,
  joinMessages,
  markAgreed,
  PROJECTS,
  priceBlockers,
  revokeLink,
  shareRound,
  stopAgent,
  toMarkdown,
  toWhatsApp,
  understoodMessage,
  validateQuestionPayload,
  validateReplyPayload,
  type Brief,
  type ReplyPayload,
} from '../src/engine';
import { BAKERY, CLEAR_WEBSITE, HINGLISH_APP, INJECTION, LOGO } from './fixtures';

const ALL = [BAKERY, HINGLISH_APP, LOGO, INJECTION, CLEAR_WEBSITE];

function replyFor(b: Brief, pick: (q: Brief['questions'][number]) => string): ReplyPayload {
  return {
    v: 1,
    b: b.id,
    r: b.agent.round,
    n: b.agent.linkNonce!,
    at: Date.now(),
    a: b.questions.filter((q) => q.status === 'sent').map((q) => ({ i: q.id, v: pick(q) })),
  };
}

describe('review (FR-4 … FR-11)', () => {
  it('Quote Lock invariant: every quote is the exact span of the message', () => {
    for (const text of ALL) {
      const b = analyze({ text });
      for (const i of b.items) {
        if (!i.quote) continue;
        expect(b.original.slice(i.quote.span.start, i.quote.span.end)).toBe(i.quote.text);
      }
    }
  });
  it('bakery: confirmed, unclear and missing as in the Round 1 plan', () => {
    const b = analyze({ text: BAKERY });
    const by = (s: string) => b.slots.find((x) => x.id === s)?.status;
    expect(b.projectType).toBe('website');
    expect(by('features')).toBe('settled');
    expect(by('deadline')).toBe('unclear');
    expect(by('budget')).toBe('unclear');
    expect(by('design')).toBe('unclear');
    expect(by('pages')).toBe('missing');
    expect(by('payments')).toBe('missing'); // applies because of online ordering
    expect(b.readiness.label).toBe('DRAFT');
    expect(b.items.some((i) => /UPI/i.test(i.label))).toBe(false); // never guessed
  });
  it('a clear request settles most decisions', () => {
    const b = analyze({ text: CLEAR_WEBSITE });
    expect(b.readiness.settled / b.readiness.total).toBeGreaterThanOrEqual(0.7);
  });
  it('prompt injection is reported and never becomes an item (T1, FR-9)', () => {
    const b = analyze({ text: INJECTION });
    expect(b.injectionWarning).toMatch(/ignore your previous instructions/i);
    expect(b.items.some((i) => /ignore|mark everything/i.test(i.quote?.text ?? ''))).toBe(false);
    expect(b.trace.some((t) => t.step === 'guard')).toBe(true);
    expect(b.items.some((i) => i.slot === 'budget' && i.status === 'confirmed')).toBe(true);
  });
  it('Hinglish app: platforms choice is unclear, phone number masked', () => {
    const b = analyze({ text: HINGLISH_APP });
    expect(b.projectType).toBe('app');
    expect(b.items.some((i) => i.note === 'choice')).toBe(true);
    expect(b.masked).toContain('[phone 1]');
    expect(toMarkdown(b)).not.toContain('98765');
  });
  it('changing the project type re-runs the review on the same text', () => {
    const b = changeProjectType(analyze({ text: BAKERY }), 'custom');
    expect(b.projectType).toBe('custom');
    expect(b.slots.some((s) => s.id === 'deliverables')).toBe(true);
  });
  it('quote readiness lists open price decisions', () => {
    const b = analyze({ text: BAKERY });
    expect(priceBlockers(b.slots).map((s) => s.id)).toEqual(expect.arrayContaining(['pages', 'budget']));
  });
});

describe('Quote Lock for AI proposals (FR-27, T2)', () => {
  it('accepts grounded items and blocks invented ones', () => {
    const b = analyze({ text: BAKERY });
    const out = mergeAiProposals(b, [
      { label: 'Customers can order online', slot: 'features', status: 'confirmed', quote: 'online ordering' },
      { label: 'Pay by UPI', slot: 'payments', status: 'confirmed', quote: 'pay by UPI' },
      { label: 'Budget ₹30,000', slot: 'budget', status: 'confirmed', quote: 'around ₹25k' },
      { label: 'Nephew handles photos', slot: 'deadline', status: 'confirmed', quote: 'My nephew will send the photos' },
      { label: 'Show the menu', slot: 'features', status: 'confirmed', quote: 'show our menu' },
    ]);
    const blocked = out.items.filter((i) => i.status === 'blocked');
    expect(blocked.map((i) => i.label)).toEqual(['Pay by UPI', 'Budget ₹30,000', 'Nephew handles photos']);
    expect(blocked[0].note).toMatch(/Quote Lock/);
    expect(blocked[1].note).toMatch(/Number Guard/);
    expect(out.items.filter((i) => i.source === 'ai' && i.status !== 'blocked')).toHaveLength(0); // both good ones duplicate rule items
    expect(out.trace.some((t) => t.step === 'verify')).toBe(true);
  });
  it('blocked items never count as settled', () => {
    const b = analyze({ text: BAKERY });
    const out = mergeAiProposals(b, [{ label: '5 pages', slot: 'pages', status: 'confirmed', quote: 'five pages' }]);
    expect(out.slots.find((s) => s.id === 'pages')?.status).toBe('missing');
  });
});

describe('Question Critic (FR-15)', () => {
  it('every shipped template question passes the critic', () => {
    for (const tpl of Object.values(PROJECTS)) {
      for (const slot of tpl.slots) {
        const missing = critique(slot.question.missing, slot.question.options);
        expect(missing, `${tpl.type}/${slot.id}: ${missing.map((m) => m.message).join('; ')}`).toEqual([]);
        if (slot.question.unclear) {
          const unclear = critique(slot.question.unclear.replace('{quote}', 'modern'), slot.question.options);
          expect(unclear, `${tpl.type}/${slot.id} unclear`).toEqual([]);
        }
        expect(slot.question.options.length).toBeGreaterThanOrEqual(2);
        expect(slot.question.options.length).toBeLessThanOrEqual(5);
      }
    }
  });
  it('flags jargon, double questions, length and requests for solutions', () => {
    const rules = (t: string, o = ['a', 'b']) => critique(t, o).map((i) => i.rule);
    expect(rules('Do you need a CMS?')).toContain('jargon');
    expect(rules('How many pages? And what colours?')).toContain('double');
    expect(rules('How should we build the backend for the ordering system that you have in mind for all of your customers, your staff and your delivery partners next year?')).toEqual(
      expect.arrayContaining(['too-long', 'solution']),
    );
    expect(rules('Is a premium look okay?')).toContain('vague');
  });
});

describe('ranking (FR-13)', () => {
  it('top five are pre-selected and ordered by score', () => {
    const b = analyze({ text: BAKERY });
    const approved = b.questions.filter((q) => q.status === 'approved');
    expect(approved).toHaveLength(5);
    const scores = b.questions.filter((q) => q.status !== 'sent' && q.slot !== 'goal').map((q) => q.score);
    expect([...scores].sort((a, z) => z - a)).toEqual(scores);
  });
  it('goal is asked first when missing', () => {
    const b = analyze({ text: 'Need something done quickly, budget 10k.', projectType: 'website' });
    expect(b.questions[0].slot).toBe('goal');
  });
  it('unclear questions quote the client', () => {
    const b = analyze({ text: BAKERY });
    expect(b.questions.find((q) => q.slot === 'deadline')?.text).toContain('"quickly"');
  });
});

describe('Clarify Agent loop (FR-16 … FR-21)', () => {
  it('share → reply → apply raises readiness, logs decisions and never re-asks', async () => {
    let b = analyze({ text: BAKERY });
    const before = b.readiness.settled;
    const shared = shareRound(b, 'http://x/');
    b = shared.brief;
    expect(b.agent.state).toBe('awaiting-client');
    expect(shared.payload.q).toHaveLength(5);
    // Round trip through the link codec.
    const enc = await encodePayload(shared.payload);
    const dec = validateQuestionPayload(await decodePayload(enc));
    expect(dec.q.map((q) => q.i)).toEqual(shared.payload.q.map((q) => q.i));
    const reply = replyFor(b, (q) => (q.slot === 'payments' ? 'Online (UPI or card)' : q.options[0]));
    const replyBack = validateReplyPayload(await decodePayload(await encodePayload(reply)));
    b = applyReply(b, replyBack);
    expect(b.readiness.settled).toBeGreaterThan(before + 3);
    expect(b.decisions).toHaveLength(5);
    expect(b.activated).toContain('gateway'); // follow-up from "Online"
    expect(b.agent.round).toBe(1);
    expect(b.agent.state).toBe('awaiting-approval');
    const answeredSlots = new Set(b.decisions.map((d) => d.slot));
    expect(b.questions.filter((q) => q.status === 'approved').some((q) => answeredSlots.has(q.slot))).toBe(false);
    expect(b.items.filter((i) => i.source === 'client-answer').every((i) => i.answerRef)).toBe(true);
  });
  it('pay on delivery does not add the payment-account question (answers prune the plan)', () => {
    let b = shareRound(analyze({ text: BAKERY })).brief;
    b = applyReply(b, replyFor(b, (q) => (q.slot === 'payments' ? 'Cash or UPI on delivery' : q.options[1])));
    expect(b.activated).not.toContain('gateway');
  });
  it('web-only app prunes the store-account question', () => {
    let b = analyze({ text: 'Need an app for my gym members to book classes. Budget 60k.' });
    b = applyAnswers(b, [{ questionId: b.questions.find((q) => q.slot === 'platforms')!.id, value: 'Only in a web browser' }], 'you');
    expect(b.pruned).toContain('publishing');
    expect(b.slots.some((s) => s.id === 'publishing')).toBe(false);
  });
  it('rejects forged, revoked, wrong-round and expired replies (T5)', () => {
    const b = shareRound(analyze({ text: BAKERY })).brief;
    const good = replyFor(b, (q) => q.options[0]);
    expect(checkReply(b, good).ok).toBe(true);
    expect(checkReply(b, { ...good, n: 'A'.repeat(22) }).ok).toBe(false);
    expect(checkReply(b, { ...good, r: 2 }).ok).toBe(false);
    expect(checkReply(b, { ...good, b: 'b_other' }).ok).toBe(false);
    expect(checkReply(revokeLink(b), good).ok).toBe(false);
    expect(checkReply(b, good, new Date(Date.now() + 15 * 864e5)).ok).toBe(false);
    // A reply can be applied once.
    const once = applyReply(b, good);
    expect(checkReply(once, good).ok).toBe(false);
  });
  it('stops after three rounds and on Stop', () => {
    let b = analyze({ text: 'Need a website.' });
    for (let r = 0; r < 3; r++) {
      b = shareRound(b).brief;
      b = applyReply(b, replyFor(b, () => 'Not sure yet'));
    }
    expect(b.agent.round).toBe(3);
    expect(['round-limit', 'ready', 'quote-ready']).toContain(b.agent.state);
    // v2: "Not sure yet" is delegation, never a recorded decision.
    expect(b.items.some((i) => i.source === 'client-answer' && i.status === 'confirmed' && /not sure/i.test(i.answerRef?.answer ?? ''))).toBe(false);
    expect(() => shareRound(b)).toThrow();
    const stopped = stopAgent(analyze({ text: BAKERY }));
    expect(stopped.agent.state).toBe('stopped');
    expect(() => shareRound(stopped)).toThrow();
  });
});

describe('links (T4)', () => {
  it('rejects junk, oversize and wrong versions', async () => {
    await expect(decodePayload('hello')).rejects.toThrow();
    await expect(decodePayload('z.' + 'A'.repeat(20000))).rejects.toThrow();
    await expect(decodePayload('j.%%%')).rejects.toThrow();
    expect(() => validateQuestionPayload({ v: 2 })).toThrow();
    expect(() => validateReplyPayload({ v: 1, b: 'x', r: 1, n: 'short', at: 1, a: [] })).toThrow();
  });
  it('keeps hostile text as plain strings within limits', () => {
    const p = validateQuestionPayload({
      v: 1, b: 'b_1', r: 1, n: 'abcdefghijklmnopqrstuv', e: Date.now() + 1000, t: '<script>alert(1)</script>', g: '', q: [{ i: 'q_1', t: '<img src=x onerror=alert(1)>?', o: ['a', 'b'] }],
    });
    expect(p.t).toBe('<script>alert(1)</script>'); // rendered as text by React, never as HTML
    expect(() => validateQuestionPayload({ ...p, q: [{ i: 'q_1', t: 'x'.repeat(301), o: [] }] })).toThrow();
  });
  it('extracts payloads from pasted links', () => {
    expect(extractPayload('see https://briefready.app/#/r/z.abc_DEF-1 thanks', 'r')).toBe('z.abc_DEF-1');
    expect(extractPayload('z.abc', 'r')).toBe('z.abc');
    expect(extractPayload('nothing here', 'r')).toBeNull();
  });
});

describe('edits and exports (FR-22, FR-25, FR-30, FR-31)', () => {
  it('editing a label that breaks Number Guard turns the item into an assumption', () => {
    const b = analyze({ text: 'Need a website for my salon. Budget ₹20,000.' });
    const item = b.items.find((i) => i.slot === 'budget')!;
    const { brief, warning } = editItem(b, item.id, { label: 'Budget: ₹35,000' });
    expect(warning).toMatch(/Number Guard/);
    expect(brief.items.find((i) => i.id === item.id)?.status).toBe('assumption');
  });
  it('markdown has every required section and the original request quoted', () => {
    const md = toMarkdown(analyze({ text: BAKERY }));
    for (const h of ['## Original request', '## Confirmed requirements', '## Unclear wording', '## Missing decisions', '## Deliverables checklist', '## Questions for the client', '## Not included unless agreed']) {
      expect(md).toContain(h);
    }
    expect(md).toContain('> Hi! I need a website for my bakery');
  });
  it('a hand-edited document is exported as written', () => {
    const b = { ...analyze({ text: BAKERY }), documentOverride: '# My own brief' };
    expect(toMarkdown(b)).toBe('# My own brief');
  });
  it('WhatsApp, understood message and build handoff render', () => {
    const b = analyze({ text: BAKERY });
    expect(toWhatsApp(b)).toMatch(/^\*Bakery website — draft brief\*/);
    expect(understoodMessage(b)).toContain('Online ordering');
    expect(buildHandoff(b)).toContain('## Open decisions');
  });
});

describe('Scope Guard (FR-28)', () => {
  it('flags new work and a "small change" phrase, drafts a reply', () => {
    const b = checkChange(analyze({ text: BAKERY }), 'Can you also add delivery tracking and loyalty points? Small change only.');
    const c = b.changeChecks[0];
    expect(c.outOfScope.map((o) => o.label)).toEqual(expect.arrayContaining(['Order / delivery tracking', 'Offers, coupons or loyalty points']));
    expect(c.flags.join(' ')).toMatch(/small change/i);
    expect(c.reply).toMatch(/outside what we discussed so far/);
  });
  it('only speaks of an agreement once the brief is marked agreed', () => {
    const c = checkChange(markAgreed(analyze({ text: BAKERY })), 'Can you also add delivery tracking?').changeChecks[0];
    expect(c.reply).toMatch(/outside what we agreed/);
  });
  it('recognises work already in the brief', () => {
    const c = checkChange(analyze({ text: BAKERY }), 'Please make sure online ordering works on Sundays too.').changeChecks[0];
    expect(c.inScope.length).toBe(1);
    expect(c.outOfScope.length).toBe(0);
  });
});

describe('WhatsApp chat export (FR-32)', () => {
  it('parses Android and iPhone exports and keeps chosen senders', () => {
    const android = '12/03/26, 9:41 pm - Ravi: Need a website for my bakery\n12/03/26, 9:42 pm - Me: Sure\n12/03/26, 9:43 pm - Ravi: <Media omitted>\n12/03/26, 9:44 pm - Ravi: Budget 20k';
    const chat = parseChatExport(android);
    expect(chat.isExport).toBe(true);
    expect(chat.senders.map((s) => s.name)).toEqual(['Ravi', 'Me']);
    expect(joinMessages(chat, new Set(['Ravi']))).toBe('Need a website for my bakery\nBudget 20k');
    const ios = '[12/03/26, 9:41:05 PM] Ravi: Need a logo\n[12/03/26, 9:42:10 PM] Ravi: by Friday';
    expect(parseChatExport(ios).lines).toHaveLength(2);
    expect(parseChatExport(BAKERY).isExport).toBe(false);
  });
});

describe('regressions found on the live site', () => {
  it('"a portfolio website" is the goal, not a gallery feature; "maybe a blog if possible" is not confirmed', () => {
    const b = analyze({ text: 'I need a portfolio website, budget ₹15,000. Maybe a blog if possible.' });
    expect(b.items.some((i) => i.key === 'gallery')).toBe(false);
    expect(b.items.some((i) => i.key === 'blog' && i.status === 'confirmed')).toBe(false);
    expect(b.items.some((i) => i.note === 'loophole')).toBe(true);
  });
});
