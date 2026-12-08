// Question drafting and ranking (FR-12, FR-13).
//
// score = impact × EIG × (1 + 0.5 · open dependents) − effort
// The goal question is pinned first when it is missing: developers ask "why"
// before details (K C et al., RE 2025).
//
// EIG: every question offers an enumerated set of k roughly balanced answers, so
// under a uniform prior its expected information gain is exactly log2(k) bits
// (Kobalczyk et al., ICLR 2025, Corollary 1) — no model sampling is needed.
// Impact weights reflect what a freelancer needs first: decisions that move the
// quote and the schedule. Effort follows the paper's U(q) = EIG(q) − c(q).
import type { ProjectTemplate, SlotTemplate } from './projects/types';
import { uid } from './text';
import type { BriefItem, Impact, Question, SlotState } from './types';

export const IMPACT_WEIGHT: Record<Impact, number> = {
  price: 3,
  timeline: 3,
  scope: 2,
  legal: 2,
  design: 1,
  content: 1,
  tech: 1,
};

export const MULTI_EFFORT = 0.5;
export const PER_ROUND = 5;

export function impactOf(impacts: Impact[]): number {
  return Math.min(8, impacts.reduce((sum, i) => sum + IMPACT_WEIGHT[i], 0));
}

export function eig(optionCount: number): number {
  return optionCount >= 2 ? Math.log2(optionCount) : 0.5;
}

export function scoreParts(slot: SlotTemplate, optionCount: number, openDependents: number) {
  const blocks = impactOf(slot.impacts);
  const openness = eig(optionCount);
  const effort = slot.question.multi ? MULTI_EFFORT : 0;
  const score = blocks * openness * (1 + 0.5 * openDependents) - effort;
  return { score: Math.round(score * 100) / 100, parts: { blocks, openness: Math.round(openness * 100) / 100, dependents: openDependents } };
}

/** Draft the question for one open slot, quoting the client's vague words when there are any. */
export function draftQuestion(_tpl: ProjectTemplate, slot: SlotTemplate, state: SlotState, items: BriefItem[], openSlots: Set<string>): Question {
  const unclearItem = items.find((i) => i.slot === slot.id && i.status === 'unclear' && i.quote && !i.note?.startsWith('clarified'));
  let text = slot.question.missing;
  let options = slot.question.options;
  let multi = Boolean(slot.question.multi);
  let about: string | undefined;
  if (state.status === 'unclear' && unclearItem) {
    about = unclearItem.quote!.text;
    const template = unclearItem.note === 'loophole' || unclearItem.note === 'choice' ? undefined : slot.question.unclear;
    text = template ? template.replace('{quote}', about) : `You wrote "${about}". Which fits best?`;
    // The readings of the client's own words are a better, smaller option set (higher EIG per effort).
    if (unclearItem.readings && unclearItem.readings.length >= 2) {
      options = unclearItem.readings;
      multi = false;
    }
  } else if (state.status === 'assumed') {
    const assumed = items.find((i) => i.slot === slot.id && i.status === 'assumption');
    if (assumed) {
      text = `I've assumed "${assumed.label}". Is that right?`;
      options = ['Yes, that is right', 'No, let me explain'];
      multi = false;
    }
  }
  const openDependents = (slot.dependents ?? []).filter((d) => openSlots.has(d)).length;
  const { score, parts } = scoreParts({ ...slot, question: { ...slot.question, multi } }, options.length, openDependents);
  return {
    id: uid('q'),
    slot: slot.id,
    text,
    options: [...options],
    multi,
    why: slot.why,
    impacts: slot.impacts,
    score,
    scoreParts: parts,
    status: 'proposed',
    about,
  };
}

/** Rank: goal first, then score, then unclear before missing (the client raised it), then template order. */
export function rankQuestions(
  questions: Question[],
  slots: SlotState[],
  tpl: ProjectTemplate,
  policy: 'score' | 'template' | 'random' = 'score',
  seed = 1,
): Question[] {
  const order = new Map(tpl.slots.map((s, i) => [s.id, i]));
  const status = new Map(slots.map((s) => [s.id, s.status]));
  // Comparison policies used only by AgentBench.
  if (policy === 'template') return [...questions].sort((a, b) => (order.get(a.slot) ?? 99) - (order.get(b.slot) ?? 99));
  if (policy === 'random') {
    const key = (q: Question) => hash(`${seed}:${q.slot}:${q.text}`);
    return [...questions].sort((a, b) => key(a) - key(b));
  }
  return [...questions].sort(
    (a, b) =>
      Number(b.slot === 'goal') - Number(a.slot === 'goal') ||
      // v2: repair a decision the client already engaged with before opening new ones.
      repairRank(b) - repairRank(a) ||
      b.score - a.score ||
      Number(status.get(b.slot) === 'unclear') - Number(status.get(a.slot) === 'unclear') ||
      (order.get(a.slot) ?? 99) - (order.get(b.slot) ?? 99),
  );
}

/** Small deterministic string hash (FNV-1a) for seeded orderings. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** v2 repair priority: conflicts first, then follow-ups to vague answers (v1 questions have no kind). */
function repairRank(q: Question): number {
  return q.kind === 'conflict' ? 2 : q.kind === 'followup' ? 1 : 0;
}
