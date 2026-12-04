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
import { cleanInput, sentences, uid } from './text';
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

export function analyze(input: AnalyzeInput, now = new Date()): Brief {
  const original = cleanInput(input.text);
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
    decisions: [],
    trace: [],
    agent: { round: 0, maxRounds: MAX_ROUNDS, perRound: PER_ROUND, state: 'awaiting-approval' },
    readiness: { settled: 0, total: 0, label: 'DRAFT' },
    injectionWarning: ex.injection ? ex.injection.text : undefined,
    clientName: input.clientName?.trim() ?? '',
    freelancerName: input.freelancerName?.trim() ?? '',
    notes: '',
    documentOverride: null,
    aiUsed: false,
  };

  const goal = ex.items.find((i) => i.slot === 'goal' && i.status === 'confirmed');
  if (!brief.title) brief.title = goal ? goal.label.replace(/^For: /, '') : `${tpl.label} brief`;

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
  if (risks.length) trace(brief, 'guard', `Risk Radar: ${risks.length} risky phrase(s) such as "${risks[0].term}".`, 'warn', now);

  const out = recompute(brief, now);
  trace(out, 'plan', `Gap Map: ${out.readiness.settled} of ${out.readiness.total} decisions settled.`, 'info', now);
  selectRound(out, now);
  return out;
}

/** Re-run the review on the same text with another project type (FR-2). */
export function changeProjectType(brief: Brief, type: ProjectType, now = new Date()): Brief {
  const next = analyze({ text: brief.original, projectType: type, title: brief.title, id: brief.id, clientName: brief.clientName, freelancerName: brief.freelancerName }, now);
  next.createdAt = brief.createdAt;
  next.version = brief.version + 1;
  return next;
}

export function recompute(input: Brief, now = new Date()): Brief {
  const brief = clone(input);
  const tpl = template(brief.projectType);
  brief.slots = computeSlots(tpl, brief);
  brief.readiness = computeReadiness(brief.slots, brief.readiness.label === 'AGREED');
  brief.questions = refreshQuestions(brief);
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
  return [...fixed, ...rankQuestions(kept, brief.slots, tpl)];
}

/** The agent pre-selects the top questions for the next round; nothing is shared yet (FR-13, FR-14). */
export function selectRound(brief: Brief, now = new Date()): Brief {
  if (brief.agent.state === 'stopped') return brief;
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
