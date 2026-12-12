// analyze() orchestrates one review (FR-1 … FR-11); recompute() keeps every
// derived part (slots, readiness, questions, deliverables, scope fence) in step
// after any edit or answer. Both are pure: they return new objects.
import { buildDeliverables, buildScopeFence } from './deliverables';
import { detectProjectType } from './detect';
import { extractItems } from './extract';
import { computeReadiness, computeSlots } from './gapMap';
import { applyMask, findPrivate } from './privacy';
import { template } from './projects';
import { draftQuestion, PER_ROUND, rankQuestions } from './questions';
import { draftQuestionV2, MAX_ASKS_PER_DECISION, MIN_VALUE } from './agentV2';
import { formatMoney } from './numbers';
import { buildQuote, fmtRange, rupeeValues } from './pricing/quote';
import { composeMessage, type InputSource } from './sources';
import { capitalise, cleanInput, sentences, uid } from './text';
import type { Brief, ProjectType, Question, TraceStep } from './types';
import { scanRisks, scanVagueness } from './vagueness';

export interface AnalyzeInput {
  text: string;
  projectType?: ProjectType | 'auto';
  title?: string;
  clientName?: string;
  freelancerName?: string;
  /** Reuse an id (used when the project type is changed). */
  id?: string;
  /** Agent settings; defaults to the v2 agent with score ordering. */
  agent?: { version?: 1 | 2; order?: 'score' | 'template' | 'random'; seed?: number; rupee?: boolean };
  /** The freelancer's own rates for the Live Rupee Quote (rate id → amount). */
  rates?: Record<string, number>;
  /** Voice notes and screenshots, added to the message under headers (docs/MEDIA.md). */
  sources?: InputSource[];
  /** Sources already placed in `text` (offsets set), when the message is analysed again. */
  placedSources?: InputSource[];
}

export const MAX_ROUNDS = 3;
export const LINK_DAYS = 14;

export function trace(brief: Brief, step: TraceStep['step'], text: string, level: TraceStep['level'] = 'info', now = new Date()): void {
  brief.trace.push({ at: now.toISOString(), step, text, level });
  if (brief.trace.length > 200) brief.trace.splice(0, brief.trace.length - 200);
}

export function clone(brief: Brief): Brief {
  return structuredClone(brief);
}

/** "For: juice shop" → "Juice shop website"; other purpose labels already read as a title. */
function titleOf(label: string, noun: string): string {
  const who = label.match(/^For: (.+)$/)?.[1];
  return who ? `${capitalise(who)}${noun === 'project' ? ' project' : ` ${noun}`}` : label;
}

export function analyze(input: AnalyzeInput, now = new Date()): Brief {
  // Typed text first, then each voice note or screenshot under its header; offsets stay exact because
  // the typed part is cleaned before the sources are placed and source words are cleaned as they are read.
  const composed = input.sources?.length ? composeMessage(cleanInput(input.text), input.sources) : { text: input.text, sources: input.placedSources ?? [] };
  const original = cleanInput(composed.text);
  const placed = composed.sources.filter((s) => s.offset !== undefined && s.offset + s.text.length <= original.length);
  const words = original.split(/\s+/).filter(Boolean).length;
  const privacy = findPrivate(original);
  const detected = detectProjectType(original);
  const type: ProjectType = !input.projectType || input.projectType === 'auto' ? detected : input.projectType;
  const tpl = template(type);
  const vague = scanVagueness(original, privacy.map((p) => p.span));
  const risks = scanRisks(original);
  const ex = extractItems(original, tpl, vague, risks, privacy);

  const brief: Brief = {
    schema: 1,
    id: input.id ?? uid('b'),
    version: 1,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    title: input.title?.trim() || '',
    projectType: type,
    detectedType: detected,
    original,
    masked: applyMask(original, privacy),
    privacy,
    vague,
    risks,
    activated: ex.activated,
    pruned: [],
    featureKeys: ex.featureKeys,
    impliedDeliverables: [],
    scopeFenceEdited: false,
    changeChecks: [],
    items: ex.items,
    slots: [],
    questions: [],
    deliverables: [],
    scopeFence: [],
    ...(ex.notWanted.length ? { notWanted: ex.notWanted } : {}),
    decisions: [],
    trace: [],
    agent: {
      round: 0,
      maxRounds: MAX_ROUNDS,
      perRound: PER_ROUND,
      state: 'awaiting-approval',
      version: input.agent?.version ?? 2,
      order: input.agent?.order ?? 'score',
      seed: input.agent?.seed,
      rupee: input.agent?.rupee,
    },
    rates: input.rates ? { ...input.rates } : undefined,
    readiness: { settled: 0, total: 0, label: 'DRAFT' },
    injectionWarning: ex.injection ? ex.injection.text : undefined,
    clientName: input.clientName?.trim() ?? '',
    freelancerName: input.freelancerName?.trim() ?? '',
    notes: '',
    documentOverride: null,
    aiUsed: false,
    ...(placed.length ? { sources: placed } : {}),
  };

  const goal = ex.items.find((i) => i.slot === 'goal' && i.status === 'confirmed');
  if (!brief.title) brief.title = goal ? titleOf(goal.label, tpl.noun) : `${tpl.label} brief`;

  trace(brief, 'read', `Read the message: ${words} words, ${sentences(original).length} sentences.`, 'info', now);
  trace(
    brief,
    'mask',
    privacy.length ? `Privacy Shield masked ${privacy.length} personal detail(s) for exports and AI.` : 'Privacy Shield: no phone numbers, emails or IDs found.',
    'info',
    now,
  );
  trace(brief, 'read', `Project type: ${tpl.label}${input.projectType && input.projectType !== 'auto' ? ' (chosen by you)' : ' (detected)'}.`, 'info', now);
  if (ex.injection) trace(brief, 'guard', `Instruction-like text found and treated as data, not obeyed: "${ex.injection.text.slice(0, 80)}"`, 'warn', now);
  const confirmed = ex.items.filter((i) => i.status === 'confirmed').length;
  const unclear = ex.items.filter((i) => i.status === 'unclear').length;
  trace(brief, 'extract', `Rules found ${confirmed} confirmed item(s) and ${unclear} unclear phrase(s), each tied to the client's words.`, 'info', now);
  if (ex.notWanted.length) trace(brief, 'extract', `The client ruled out: ${ex.notWanted.map((n) => n.label).join(', ')}. Not added to the work; listed as not included.`, 'info', now);
  if (risks.length) trace(brief, 'guard', `Risk Radar: ${risks.length} risky phrase(s) such as "${risks[0].term}".`, 'warn', now);

  const out = recompute(brief, now);
  trace(out, 'plan', `Gap Map: ${out.readiness.settled} of ${out.readiness.total} decisions settled.`, 'info', now);
  selectRound(out, now);
  logQuote(out, 'message', now);
  return out;
}

/** Record the quote range after the message or a round of answers, so the UI can show it narrowing. */
export function logQuote(brief: Brief, cause: 'message' | 'answers', now = new Date()): void {
  const q = buildQuote(brief);
  const log = (brief.quoteLog ??= []);
  log.push({ round: brief.agent.round, lo: Math.round(q.total[0]), hi: Math.round(q.total[1]), at: now.toISOString(), cause });
  if (log.length > 20) log.splice(0, log.length - 20);
  const before = log.length > 1 ? log[log.length - 2] : undefined;
  if (cause === 'answers' && before && (before.lo !== log[log.length - 1].lo || before.hi !== log[log.length - 1].hi)) {
    trace(brief, 'update', `Quote moved from ${fmtRange([before.lo, before.hi])} to ${fmtRange(q.total)} with your rates.`, 'info', now);
  }
}

/** Re-run the review on the same text with another project type (FR-2). */
export function changeProjectType(brief: Brief, type: ProjectType, now = new Date(), rates?: Record<string, number>): Brief {
  const next = analyze(
    {
      text: brief.original,
      projectType: type,
      title: brief.title,
      id: brief.id,
      clientName: brief.clientName,
      freelancerName: brief.freelancerName,
      agent: { version: brief.agent.version ?? 1, order: brief.agent.order, seed: brief.agent.seed, rupee: brief.agent.rupee },
      // Rate ids mean different work in each project type, so rates are not carried across; pass the
      // freelancer's saved rates for the new type instead.
      rates,
      placedSources: brief.sources,
    },
    now,
  );
  next.createdAt = brief.createdAt;
  next.version = brief.version + 1;
  return next;
}

export function recompute(input: Brief, now = new Date()): Brief {
  const brief = clone(input);
  const tpl = template(brief.projectType);
  brief.slots = computeSlots(tpl, brief);
  if (isV2(brief) && proposeStandards(brief, now)) brief.slots = computeSlots(tpl, brief);
  brief.readiness = computeReadiness(brief.slots, brief.readiness.label === 'AGREED');
  brief.questions = isV2(brief) ? refreshQuestionsV2(brief) : refreshQuestions(brief);
  brief.deliverables = buildDeliverables(tpl, brief, brief.slots);
  if (!brief.scopeFenceEdited) brief.scopeFence = buildScopeFence(tpl, brief, brief.deliverables);
  const open = brief.slots.some((s) => s.status !== 'settled');
  if (!open && (brief.agent.state === 'awaiting-approval' || brief.agent.state === 'awaiting-client')) {
    const unanswered = brief.questions.some((q) => q.status === 'sent');
    if (!unanswered) brief.agent.state = 'ready';
  }
  brief.updatedAt = now.toISOString();
  return brief;
}

export function isV2(brief: Brief): boolean {
  return (brief.agent.version ?? 1) === 2;
}

/** Impacts a quote depends on: what it costs, when it is delivered, what it includes. */
const QUOTE_CRITICAL = new Set(['price', 'timeline', 'scope']);

/** Open decisions that still change the quote (quote readiness). */
function priceOpen(brief: Brief) {
  return brief.slots.filter((s) => (s.status === 'unclear' || s.status === 'missing') && s.impacts.some((i) => QUOTE_CRITICAL.has(i)));
}

/** Importance used for the asking threshold: impact × information gain (answerability only orders). */
function importance(q: Question): number {
  return q.scoreParts.blocks * q.scoreParts.openness;
}

/**
 * v2: once nothing open moves the price, propose the freelancer's standard term for each
 * remaining open decision that has one, as an assumption (never a fact) to confirm in one tap.
 * Returns true when it added proposals.
 */
function proposeStandards(brief: Brief, now: Date): boolean {
  if (priceOpen(brief).length) return false;
  const tpl = template(brief.projectType);
  let added = 0;
  for (const s of brief.slots) {
    if (s.status !== 'missing' && s.status !== 'unclear') continue;
    const slot = tpl.slots.find((x) => x.id === s.id);
    if (!slot?.standard) continue;
    if (brief.items.some((i) => i.slot === s.id && i.source === 'agent')) continue;
    if (brief.questions.some((q) => q.slot === s.id && (q.status === 'sent' || q.status === 'skipped'))) continue;
    brief.items.push({
      id: uid('it'),
      slot: s.id,
      label: slot.answerLabel ? slot.answerLabel(slot.standard) : `${slot.label}: ${slot.standard}`,
      status: 'assumption',
      source: 'agent',
      note: 'standard',
    });
    added++;
  }
  if (added) trace(brief, 'plan', `Enough is settled to quote. Proposed your standard terms for ${added} low-impact decision(s) as assumptions to confirm in one tap.`, 'info', now);
  return added > 0;
}

/** v2: a decision gets a (new) question unless it is settled, waiting, skipped, delegated to you, or asked twice. */
function refreshQuestionsV2(brief: Brief): Question[] {
  const tpl = template(brief.projectType);
  const planIds = new Set(brief.slots.map((s) => s.id));
  const openStates = brief.slots.filter((s) => s.status !== 'settled');
  const openIds = new Set(openStates.map((s) => s.id));
  const fixed = brief.questions.filter((q) => q.status === 'sent' || q.status === 'answered' || q.status === 'skipped');
  const kept: Question[] = brief.questions.filter((q) => (q.status === 'proposed' || q.status === 'approved') && (q.slot === 'custom' || (q.edited && openIds.has(q.slot))));
  const askedTexts = (slotId: string) => (brief.askLog ?? []).filter((a) => a.slot === slotId).map((a) => a.text);
  const ctx = { planIds, activated: new Set(brief.activated), openSlots: openIds };
  const previous = new Map(brief.questions.filter((q) => q.status === 'approved').map((q) => [q.slot, q]));
  for (const state of openStates) {
    if (kept.some((q) => q.slot === state.id)) continue;
    const history = fixed.filter((q) => q.slot === state.id);
    if (history.some((q) => q.status === 'sent' || q.status === 'skipped')) continue;
    if (history.filter((q) => q.status === 'answered').length >= MAX_ASKS_PER_DECISION) continue;
    if (askedTexts(state.id).length >= MAX_ASKS_PER_DECISION) continue; // asked twice already, answered or not
    const mine = brief.items.filter((i) => i.slot === state.id);
    if (mine.some((i) => i.note === 'delegated')) continue; // the client asked you to propose it
    const slot = tpl.slots.find((s) => s.id === state.id);
    if (!slot) continue;
    const q = draftQuestionV2(tpl, slot, state, brief.items, { ...ctx, asked: askedTexts(state.id) });
    // A decision the client already skipped is less likely to be answered now (answerability, EVPI):
    // its re-ask ranks below questions the client has not seen yet.
    if (askedTexts(state.id).length && !history.some((h) => h.status === 'answered') && q.kind === 'decide') {
      q.score = Math.round(q.score * SKIPPED_DISCOUNT * 100) / 100;
      q.reason = `${q.reason ?? ''}${q.reason ? ' · ' : ''}skipped last time, so asked after new questions`;
    }
    const prev = previous.get(state.id);
    kept.push(prev ? { ...q, id: prev.id, status: 'approved' } : q);
  }
  addRupeeValue(brief, kept);
  return [...fixed, ...rankQuestions(kept, brief.slots, tpl, brief.agent.order, brief.agent.seed)];
}

/** Score multiplier for re-asking a decision the client skipped. */
export const SKIPPED_DISCOUNT = 0.5;

/** Weight of the rupee term: score += RUPEE_WEIGHT × log2(1 + rupees / 1000). */
export const RUPEE_WEIGHT = 2;

/** Live Rupee Quote: how much each question would narrow the quote, added to its value and its reason. */
function addRupeeValue(brief: Brief, questions: Question[]): void {
  const values = rupeeValues(brief);
  for (const q of questions) {
    const d = values.get(q.slot);
    if (!d || d.rupees <= 0) continue;
    q.rupees = d.rupees;
    q.decidesBudget = d.decidesBudget;
    if (brief.agent.rupee !== false) q.score = Math.round((q.score + RUPEE_WEIGHT * Math.log2(1 + d.rupees / 1000)) * 100) / 100;
    const money =
      q.slot === 'budget'
        ? `up to ${formatMoney(d.rupees * 2)} of the quote may run past the budget; this shows whether it is firm`
        : `could narrow your quote by about ${formatMoney(d.rupees)}${d.decidesBudget ? ' and decides whether it fits the budget' : ''}`;
    q.reason = q.reason ? `${q.reason} · ${money}` : money;
  }
}

function refreshQuestions(brief: Brief): Question[] {
  const tpl = template(brief.projectType);
  const openStates = brief.slots.filter((s) => s.status !== 'settled');
  const openIds = new Set(openStates.map((s) => s.id));
  const fixed = brief.questions.filter((q) => q.status === 'sent' || q.status === 'answered' || q.status === 'skipped');
  const asked = new Set(fixed.map((q) => q.slot));
  const kept: Question[] = [];
  for (const q of brief.questions) {
    if (q.status !== 'proposed' && q.status !== 'approved') continue;
    if (q.slot === 'custom' || q.edited) {
      if (q.slot === 'custom' || openIds.has(q.slot)) kept.push(q);
      continue;
    }
    if (!openIds.has(q.slot) || asked.has(q.slot)) continue;
    // Re-draft so wording follows the current slot state, but keep the approval.
    const slot = tpl.slots.find((s) => s.id === q.slot);
    const state = openStates.find((s) => s.id === q.slot);
    if (!slot || !state) continue;
    const fresh = draftQuestion(tpl, slot, state, brief.items, openIds);
    kept.push({ ...fresh, id: q.id, status: q.status });
  }
  const covered = new Set([...kept.map((q) => q.slot), ...asked]);
  for (const state of openStates) {
    if (covered.has(state.id)) continue;
    const slot = tpl.slots.find((s) => s.id === state.id);
    if (slot) kept.push(draftQuestion(tpl, slot, state, brief.items, openIds));
  }
  return [...fixed, ...rankQuestions(kept, brief.slots, tpl, brief.agent.order, brief.agent.seed)];
}

/** The agent pre-selects the top questions for the next round; nothing is shared yet (FR-13, FR-14). */
export function selectRound(brief: Brief, now = new Date()): Brief {
  if (brief.agent.state === 'stopped') return brief;
  if (isV2(brief)) return selectRoundV2(brief, now);
  const open = brief.questions.filter((q) => q.status === 'proposed' || q.status === 'approved');
  const already = open.filter((q) => q.status === 'approved').length;
  let picked = already;
  for (const q of open) {
    if (picked >= brief.agent.perRound) break;
    if (q.status === 'proposed') {
      q.status = 'approved';
      picked++;
    }
  }
  if (open.length === 0) {
    brief.agent.state = brief.slots.every((s) => s.status === 'settled') ? 'ready' : brief.agent.state;
    if (brief.agent.state === 'ready') trace(brief, 'plan', 'Every decision is settled. The brief is READY.', 'info', now);
    return brief;
  }
  if (brief.agent.round >= brief.agent.maxRounds) {
    brief.agent.state = 'round-limit';
    trace(brief, 'stop', `Stopped after ${brief.agent.maxRounds} rounds so the client is not nagged; settle the rest yourself.`, 'warn', now);
    return brief;
  }
  brief.agent.state = 'awaiting-approval';
  trace(brief, 'draft', `Drafted ${open.length} question(s); picked the top ${Math.min(picked, brief.agent.perRound)} for round ${brief.agent.round + 1} by expected information gain × impact.`, 'info', now);
  trace(brief, 'approve', 'Waiting for your OK. Nothing is sent until you share it.', 'wait', now);
  return brief;
}

/**
 * v2 round building: selective (value ≥ MIN_VALUE, repair questions always), at most perRound,
 * and a quote-ready stop when nothing open moves the price.
 */
function selectRoundV2(brief: Brief, now: Date): Brief {
  const pool = brief.questions.filter((q) => q.status === 'proposed' || q.status === 'approved');
  const quoteReady = priceOpen(brief).length === 0;
  const eligible = pool.filter((q) => {
    if (q.status === 'approved' && q.edited) return true;
    if (q.slot === 'custom') return q.status === 'approved';
    if (quoteReady) return q.kind === 'confirm' || q.kind === 'conflict' || q.kind === 'followup';
    return q.slot === 'goal' || q.kind === 'conflict' || q.kind === 'followup' || q.kind === 'confirm' || importance(q) >= MIN_VALUE;
  });
  for (const q of pool) if (q.status === 'approved' && !eligible.includes(q)) q.status = 'proposed';
  let picked = eligible.filter((q) => q.status === 'approved').length;
  for (const q of eligible) {
    if (picked >= brief.agent.perRound) break;
    if (q.status === 'proposed') {
      q.status = 'approved';
      picked++;
    }
  }
  const allSettled = brief.slots.every((s) => s.status === 'settled');
  if (picked === 0) {
    if (allSettled) {
      brief.agent.state = 'ready';
      trace(brief, 'plan', 'Every decision is settled. The brief is READY.', 'info', now);
    } else if (quoteReady) {
      brief.agent.state = 'quote-ready';
      const left = brief.slots.filter((s) => s.status !== 'settled').map((s) => s.label.toLowerCase());
      trace(brief, 'stop', `Ready to quote: nothing open changes the price, timeline or scope. Left for you (low-impact or yours to propose): ${left.join(', ')}.`, 'info', now);
    } else {
      brief.agent.state = 'round-limit';
      trace(brief, 'stop', 'No question is worth sending now; settle the remaining decisions yourself or add a question.', 'warn', now);
    }
    return brief;
  }
  if (brief.agent.round >= brief.agent.maxRounds) {
    for (const q of brief.questions) if (q.status === 'approved') q.status = 'proposed';
    brief.agent.state = quoteReady ? 'quote-ready' : 'round-limit';
    trace(brief, 'stop', `Stopped after ${brief.agent.maxRounds} rounds so the client is not nagged; settle the rest yourself.`, 'warn', now);
    return brief;
  }
  brief.agent.state = 'awaiting-approval';
  const skipped = pool.length - eligible.length;
  trace(
    brief,
    'draft',
    `Round ${brief.agent.round + 1}: picked ${picked} question(s) by value of the answer${skipped ? `; ${skipped} low-value one(s) left for you to add if wanted` : ''}${quoteReady ? ' — quote-ready, so only confirmations' : ''}.`,
    'info',
    now,
  );
  trace(brief, 'approve', 'Waiting for your OK. Nothing is sent until you share it.', 'wait', now);
  return brief;
}
