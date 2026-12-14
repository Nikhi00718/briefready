// Clarify Agent (FR-12 … FR-21). A small deterministic planner: it drafts and
// ranks questions, waits for the freelancer's OK, turns answers into confirmed
// items with receipts, prunes or adds follow-ups, and stops by rule. It never
// sends anything itself; every share is a user action.
import { classifyAnswer, stripConfirmation } from './agentV2';
import { clone, isV2, LINK_DAYS, logQuote, recompute, selectRound, trace } from './brief';
import { critique, type CriticIssue } from './critic';
import { resolveSlot } from './extract';
import { isExpired, newNonce, type QuestionPayload, type ReplyPayload } from './links';
import { template } from './projects';
import type { SlotTemplate } from './projects/types';
import { uid } from './text';
import type { Brief, BriefItem, Question } from './types';

export class AgentError extends Error {}

function q(brief: Brief, id: string): Question {
  const found = brief.questions.find((x) => x.id === id);
  if (!found) throw new AgentError('Question not found.');
  return found;
}

export function setQuestionSelected(input: Brief, id: string, selected: boolean): Brief {
  const brief = clone(input);
  const question = q(brief, id);
  if (question.status === 'proposed' || question.status === 'approved') question.status = selected ? 'approved' : 'proposed';
  brief.updatedAt = new Date().toISOString();
  return brief;
}

export function editQuestion(input: Brief, id: string, patch: { text?: string; options?: string[] }): { brief: Brief; issues: CriticIssue[] } {
  const brief = clone(input);
  const question = q(brief, id);
  if (question.status !== 'proposed' && question.status !== 'approved') throw new AgentError('Only questions not yet shared can be edited.');
  if (patch.text !== undefined) question.text = patch.text.slice(0, 300);
  if (patch.options !== undefined) question.options = patch.options.map((o) => o.slice(0, 120)).filter((o) => o.trim()).slice(0, 6);
  question.edited = true;
  brief.updatedAt = new Date().toISOString();
  return { brief, issues: critique(question.text, question.options) };
}

export function addQuestion(input: Brief, text: string, options: string[]): Brief {
  const brief = clone(input);
  brief.questions.push({
    id: uid('q'),
    slot: 'custom',
    text: text.slice(0, 300),
    options: options.filter((o) => o.trim()).slice(0, 6),
    multi: false,
    why: 'Added by you.',
    impacts: [],
    score: 0,
    scoreParts: { blocks: 0, openness: 0, dependents: 0 },
    status: 'approved',
    edited: true,
  });
  return brief;
}

export function skipQuestion(input: Brief, id: string): Brief {
  const brief = clone(input);
  const question = q(brief, id);
  if (question.status === 'proposed' || question.status === 'approved') question.status = 'skipped';
  return recompute(brief);
}

/** Share the approved questions as round N (FR-16). Returns the link payload to encode. */
export function shareRound(input: Brief, origin = '', now = new Date()): { brief: Brief; payload: QuestionPayload } {
  const brief = clone(input);
  if (brief.agent.state === 'stopped') throw new AgentError('The agent is stopped. Resume it first.');
  if (brief.agent.round >= brief.agent.maxRounds && brief.agent.state !== 'awaiting-client') throw new AgentError(`The ${brief.agent.maxRounds}-round limit is reached.`);
  const approved = brief.questions.filter((x) => x.status === 'approved');
  // Re-sharing the live round (e.g. to copy the link again) keeps the same round and nonce.
  if (approved.length === 0 && brief.agent.state === 'awaiting-client' && brief.agent.linkNonce) {
    return { brief, payload: payloadFor(brief, brief.questions.filter((x) => x.status === 'sent' && x.round === brief.agent.round)) };
  }
  if (approved.length === 0) throw new AgentError('Select at least one question to share.');
  brief.agent.round += 1;
  for (const x of approved) {
    x.status = 'sent';
    x.round = brief.agent.round;
  }
  brief.agent.linkNonce = newNonce();
  brief.askLog = [...(brief.askLog ?? []), ...approved.map((x) => ({ slot: x.slot, text: x.text, round: brief.agent.round }))];
  brief.agent.linkExpires = new Date(now.getTime() + LINK_DAYS * 864e5).toISOString();
  brief.agent.state = 'awaiting-client';
  trace(brief, 'send', `Round ${brief.agent.round} shared by you: ${approved.length} question(s). Link expires in ${LINK_DAYS} days.${origin ? '' : ''}`, 'info', now);
  return { brief, payload: payloadFor(brief, approved) };
}

/** The live round's link payload (same round and one-time code), to send the link again; none when no round is waiting. */
export function currentRoundPayload(brief: Brief): QuestionPayload | undefined {
  if (brief.agent.state !== 'awaiting-client' || !brief.agent.linkNonce) return undefined;
  const sent = brief.questions.filter((x) => x.status === 'sent' && x.round === brief.agent.round);
  return sent.length ? payloadFor(brief, sent) : undefined;
}

function payloadFor(brief: Brief, questions: Question[]): QuestionPayload {
  const tpl = template(brief.projectType);
  return {
    v: 1,
    b: brief.id,
    r: brief.agent.round,
    n: brief.agent.linkNonce!,
    e: Date.parse(brief.agent.linkExpires!),
    t: `A few quick questions about your ${brief.title || tpl.noun}`.slice(0, 140),
    g: tpl.greeting,
    f: brief.freelancerName || undefined,
    q: questions.map((x) => ({ i: x.id, t: x.text, o: x.options, ...(x.multi ? { m: 1 as const } : {}) })),
  };
}

export function revokeLink(input: Brief, now = new Date()): Brief {
  const brief = clone(input);
  brief.agent.linkNonce = undefined;
  trace(brief, 'guard', 'Answer link revoked by you; replies to it will be refused.', 'warn', now);
  return brief;
}

export interface ReplyCheck {
  ok: boolean;
  reason?: string;
  matched: { question: Question; value: string }[];
}

/** Check a decoded reply against the local brief before applying it (FR-21). */
export function checkReply(brief: Brief, reply: ReplyPayload, now = new Date()): ReplyCheck {
  const fail = (reason: string): ReplyCheck => ({ ok: false, reason, matched: [] });
  if (reply.b !== brief.id) return fail('This reply belongs to a different brief.');
  if (!brief.agent.linkNonce) return fail('The answer link for this brief was revoked or already used.');
  if (reply.n !== brief.agent.linkNonce) return fail('This reply does not match the live answer link (it may be old or forged).');
  if (reply.r !== brief.agent.round) return fail(`This reply is for round ${reply.r}, but the brief is on round ${brief.agent.round}.`);
  if (brief.agent.linkExpires && isExpired({ e: Date.parse(brief.agent.linkExpires) }, now.getTime())) return fail('The answer link has expired.');
  const matched: ReplyCheck['matched'] = [];
  for (const a of reply.a) {
    const question = brief.questions.find((x) => x.id === a.i);
    if (!question || question.status !== 'sent' || question.round !== reply.r) continue;
    matched.push({ question, value: a.v.trim() });
  }
  if (matched.length === 0) return fail('The reply has no answers to questions in this round.');
  return { ok: true, matched };
}

export function applyReply(input: Brief, reply: ReplyPayload, now = new Date()): Brief {
  const check = checkReply(input, reply, now);
  if (!check.ok) throw new AgentError(check.reason);
  const next = applyAnswers(input, check.matched.map((m) => ({ questionId: m.question.id, value: m.value })), 'client', now);
  next.agent.linkNonce = undefined; // one reply per round
  return next;
}

/**
 * Apply answers (FR-18, FR-19). Each answer becomes a confirmed item with a receipt,
 * is logged in the Decision Log, may activate/prune follow-up slots, and closes the
 * question for good. Then the agent plans the next round or stops.
 */
export function applyAnswers(input: Brief, answers: { questionId: string; value: string }[], by: 'client' | 'you', now = new Date()): Brief {
  let brief = clone(input);
  const tpl = template(brief.projectType);
  let applied = 0;
  const round = brief.agent.round || 1;
  for (const { questionId, value } of answers) {
    const question = brief.questions.find((x) => x.id === questionId);
    const v = value.trim().slice(0, 500);
    if (!question || !v || question.status === 'answered') continue;
    question.status = 'answered';
    question.answer = v;
    question.round = question.round ?? round;
    const slotId = question.slot === 'custom' ? resolveSlot(tpl, 'features') : question.slot;
    const slot = tpl.slots.find((s) => s.id === slotId);
    brief.decisions.push({ id: uid('dec'), slot: slotId, questionId, question: question.text, answer: v, round: question.round, at: now.toISOString(), by });
    if (isV2(brief) && slot && question.slot !== 'custom') {
      const handled = applyV2Answer(brief, slot, question, v, by, now);
      if (handled) {
        applied++;
        continue;
      }
    }
    // An answer replaces a term proposed from client memory for the same decision.
    brief.items = brief.items.filter((i) => !(i.slot === slotId && i.memory));
    const parts = question.multi ? v.split(/\s*[,;]\s*/).filter(Boolean) : [v];
    for (const part of parts) {
      const label = question.slot === 'custom' ? `${question.text.replace(/\?$/, '')}: ${part}` : slot?.answerLabel ? slot.answerLabel(part) : part;
      const item: BriefItem = {
        id: uid('it'),
        slot: slotId,
        label,
        status: 'confirmed',
        source: by === 'client' ? 'client-answer' : 'you',
        answerRef: { questionId, round: question.round, answer: part },
      };
      brief.items.push(item);
    }
    for (const item of brief.items) {
      if (item.slot === slotId && item.status === 'unclear' && !item.note?.startsWith('clarified')) item.note = `clarified: ${v}`;
    }
    for (const f of slot?.followUps ?? []) {
      if (!f.when.test(v)) continue;
      if (f.activate && !brief.activated.includes(f.activate)) {
        brief.activated.push(f.activate);
        const label = tpl.slots.find((s) => s.id === f.activate)?.label ?? f.activate;
        trace(brief, 'plan', `Answer "${v}" added a follow-up decision: ${label}.`, 'info', now);
      }
      if (f.prune && !brief.pruned.includes(f.prune)) {
        brief.pruned.push(f.prune);
        const label = tpl.slots.find((s) => s.id === f.prune)?.label ?? f.prune;
        trace(brief, 'plan', `Answer "${v}" made "${label}" unnecessary; that question is pruned.`, 'info', now);
      }
      if (f.deliverable && !brief.impliedDeliverables.some((d) => d.text === f.deliverable)) {
        brief.impliedDeliverables.push({ text: f.deliverable, receipt: `client's answer: "${v}"` });
      }
    }
    applied++;
  }
  // Questions of this round the client left blank go back to the pool (they were not answered).
  for (const x of brief.questions) {
    if (x.status === 'sent' && x.round === round && by === 'client') {
      x.status = 'proposed';
      x.round = undefined;
    }
  }
  brief.version += 1;
  brief = recompute(brief, now);
  trace(brief, 'update', `Applied ${applied} answer(s) ${by === 'client' ? `from the client (round ${round})` : 'recorded by you'}: ${brief.readiness.settled}/${brief.readiness.total} settled.`, 'info', now);
  if (by === 'client' || brief.agent.state !== 'awaiting-client') {
    if (brief.agent.state !== 'stopped') brief.agent.state = 'awaiting-approval';
    selectRound(brief, now);
  }
  logQuote(brief, 'answers', now);
  return brief;
}

export function stopAgent(input: Brief, now = new Date()): Brief {
  const brief = clone(input);
  brief.agent.state = 'stopped';
  brief.agent.linkNonce = undefined;
  for (const x of brief.questions) if (x.status === 'approved') x.status = 'proposed';
  trace(brief, 'stop', 'Stopped by you. No more questions will be planned.', 'warn', now);
  return brief;
}

export function resumeAgent(input: Brief, now = new Date()): Brief {
  const brief = clone(input);
  brief.agent.state = 'awaiting-approval';
  trace(brief, 'plan', 'Resumed by you.', 'info', now);
  return selectRound(recompute(brief, now), now);
}

export function markAgreed(input: Brief, now = new Date()): Brief {
  const brief = clone(input);
  brief.readiness.label = 'AGREED';
  brief.version += 1;
  trace(brief, 'approve', `Marked AGREED by you at ${brief.readiness.settled}/${brief.readiness.total} settled (version ${brief.version}).`, 'info', now);
  return brief;
}

export function unmarkAgreed(input: Brief): Brief {
  const brief = clone(input);
  brief.readiness.label = 'DRAFT';
  return recompute(brief);
}

/**
 * v2 answer understanding (docs/AGENT.md §2.3). Returns true when the answer was fully handled
 * here (delegated, vague, conflict); false lets the normal path record a clear answer.
 */
function applyV2Answer(brief: Brief, slot: SlotTemplate, question: Question, raw: string, by: 'client' | 'you', now: Date): boolean {
  const value = question.kind === 'confirm' ? stripConfirmation(raw) : raw;
  if (value !== raw) question.answer = value;
  const cls = classifyAnswer(slot, value, question.options, brief.items);
  const ref = { questionId: question.id, round: question.round ?? brief.agent.round, answer: value };
  const source = by === 'client' ? 'client-answer' : 'you';
  if (cls.kind === 'clear') {
    // A clear answer replaces any proposal or earlier unclear answer for this decision.
    brief.items = brief.items.filter((i) => !(i.slot === slot.id && (i.source === 'agent' || i.memory)));
    for (const i of brief.items) if (i.slot === slot.id && i.status === 'unclear' && i.source === 'client-answer') i.note = `clarified: ${value}`;
    if (value !== raw) {
      // Record the confirmed standard term through the normal path with the stripped value.
      question.answer = value;
      brief.items.push({ id: uid('it'), slot: slot.id, label: slot.answerLabel ? slot.answerLabel(value) : value, status: 'confirmed', source, answerRef: ref });
      for (const i of brief.items) if (i.slot === slot.id && i.status === 'unclear' && !i.note?.startsWith('clarified')) i.note = `clarified: ${value}`;
      return true;
    }
    return false;
  }
  if (cls.kind === 'delegated') {
    if (slot.standard && !brief.items.some((i) => i.slot === slot.id && i.source === 'agent')) {
      brief.items.push({ id: uid('it'), slot: slot.id, label: slot.answerLabel ? slot.answerLabel(slot.standard) : slot.standard, status: 'assumption', source: 'agent', note: 'standard', answerRef: ref });
      trace(brief, 'update', `"${slot.label}": the client asked you to suggest. Proposed your standard term "${slot.standard}" to confirm.`, 'info', now);
    } else if (!slot.standard) {
      brief.items.push({ id: uid('it'), slot: slot.id, label: `${slot.label}: client asked you to suggest`, status: 'assumption', source: 'agent', note: 'delegated', answerRef: ref });
      trace(brief, 'update', `"${slot.label}": the client asked you to suggest. It stays open for your proposal; it is not recorded as decided.`, 'info', now);
    }
    return true;
  }
  if (cls.kind === 'vague') {
    brief.items.push({ id: uid('it'), slot: slot.id, label: `${slot.label}: "${value}"`, status: 'unclear', source, note: 'answer-vague', readings: cls.readings, answerRef: ref });
    trace(brief, 'update', `"${slot.label}": the answer "${value}" is still vague, so the decision stays open for one narrower follow-up.`, 'warn', now);
    return true;
  }
  brief.items.push({ id: uid('it'), slot: slot.id, label: `${slot.label}: "${value}"`, status: 'unclear', source, note: `conflict:${cls.messageQuote}`, answerRef: ref });
  trace(brief, 'guard', `"${slot.label}": the answer "${value}" contradicts the message ("${cls.messageQuote}"). Kept open; one question will ask which is right.`, 'warn', now);
  return true;
}
