// Clarify Agent v2 (docs/AGENT.md). Pure functions; no state of their own.
//
// value(q) = impact × EIG(k) × answerability × (1 + 0.5·open dependents) + lookahead − effort
//   EIG(k)      = log2(k) over the substantive options (uniform prior; Kobalczyk et al. 2025)
//   answerability: can this client answer it? (EVPI, Rao & Daumé 2018)
//   lookahead   = Σ_f P(answer triggers follow-up f) × impact(target) × 0.5   (UoT, Hu et al. 2024)
//
// Answers are classified before they are applied: clear, delegated, vague, conflict.
import { FEATURES } from './lexicon/features';
import { compile } from './lexicon/vague';
import { findCounts, findMoney } from './numbers';
import type { ProjectTemplate, SlotTemplate } from './projects/types';
import { eig, IMPACT_WEIGHT, impactOf, MULTI_EFFORT } from './questions';
import { uid } from './text';
import type { BriefItem, Impact, Question, SlotState } from './types';
import { scanVagueness } from './vagueness';

/** Questions below this value are not put in a round automatically (selective asking; CLAM). */
export const MIN_VALUE = 3;
/** A decision is asked at most this many times (first ask + one follow-up). */
export const MAX_ASKS_PER_DECISION = 2;
export const SUGGEST_OPTION = 'Not sure — please suggest';
export const NOTHING_ELSE = 'Nothing else';

export const DELEGATION_RE =
  /\bnot sure\b|please suggest|you suggest|you decide|up to you|your call|no idea|don'?t know|do not know|pata nahi|aap batao|aap dekh lo|jo aapko theek lage|whatever you (?:think|suggest|feel)|please send a quote/i;

const META_OPTION = /suggest|not sure|nothing else/i;

export function substantive(options: string[]): string[] {
  return options.filter((o) => !META_OPTION.test(o));
}

/** Expected value of knowing which follow-ups this answer triggers (one-step lookahead). */
export function lookahead(tpl: ProjectTemplate, slot: SlotTemplate, options: string[], planIds: Set<string>, activated: Set<string>) {
  const opts = substantive(options);
  let value = 0;
  const unlocks: string[] = [];
  for (const f of slot.followUps ?? []) {
    const targetId = f.activate ?? f.prune;
    if (!targetId) continue;
    if (f.activate && (activated.has(f.activate) || planIds.has(f.activate))) continue;
    if (f.prune && !planIds.has(f.prune)) continue;
    const target = tpl.slots.find((s) => s.id === targetId);
    if (!target || !opts.length) continue;
    const p = opts.filter((o) => f.when.test(o)).length / opts.length;
    if (p === 0) continue;
    value += p * impactFor(tpl, target.impacts) * 0.5;
    unlocks.push(target.label.toLowerCase());
  }
  return { value: Math.round(value * 100) / 100, unlocks };
}

/** Impact for this project type: global weights, overridden per template (design work weighs look higher). */
export function impactFor(tpl: ProjectTemplate, impacts: Impact[]): number {
  if (!tpl.impactWeights) return impactOf(impacts);
  return Math.min(8, impacts.reduce((sum, i) => sum + (tpl.impactWeights![i] ?? IMPACT_WEIGHT[i]), 0));
}

export function valueOf(tpl: ProjectTemplate, slot: SlotTemplate, options: string[], multi: boolean, openDependents: number, look: number) {
  const blocks = impactFor(tpl, slot.impacts);
  const k = substantive(options).length;
  const openness = eig(k);
  const answerability = slot.answerability ?? 1;
  const effort = multi ? MULTI_EFFORT : 0;
  const score = blocks * openness * answerability * (1 + 0.5 * openDependents) + look - effort;
  return {
    score: Math.round(score * 100) / 100,
    parts: { blocks, openness: Math.round(openness * 100) / 100, dependents: openDependents },
    answerability,
  };
}

const IMPACT_WORDS: Record<string, string> = { price: 'price', timeline: 'timeline', scope: 'scope', legal: 'terms', design: 'look', content: 'content', tech: 'setup' };

export function reasonText(slot: SlotTemplate, options: string[], unlocks: string[], kind: string): string {
  if (kind === 'conflict') return 'The answer and the message disagree; one tap settles which is right.';
  if (kind === 'followup') return 'The answer was still vague; this narrower question pins it down.';
  if (kind === 'confirm') return 'A proposed term (your standard, or what this client agreed before) instead of an open question; one tap to confirm.';
  const moves = slot.impacts.map((i) => IMPACT_WORDS[i]).filter(Boolean);
  const bits = [`moves ${[...new Set(moves)].join(' and ')}`, `${substantive(options).length} possible answers`];
  if (unlocks.length) bits.push(`answer also settles: ${unlocks.join(', ')}`);
  if ((slot.answerability ?? 1) < 1) bits.push('some clients may not know this');
  return bits.join(' · ');
}

/** Feature key that an option text names ("Online orders" → ordering), if any. */
export function featureKeyOf(option: string): string | undefined {
  for (const f of FEATURES) if (new RegExp(compile(f.pattern).source, 'iu').test(option)) return f.key;
  return undefined;
}

export type AnswerKind = 'clear' | 'delegated' | 'vague' | 'conflict';

export interface AnswerClass {
  kind: AnswerKind;
  /** For conflicts: the message words the answer contradicts. */
  messageQuote?: string;
  /** For vague answers: possible readings. */
  readings?: string[];
}

export interface Interval {
  lo: number;
  hi: number;
}

export function moneyInterval(text: string): Interval | null {
  const qs = findMoney(text);
  if (!qs.length) return null;
  if (qs.length >= 2) return { lo: Math.min(...qs.map((q) => q.value)), hi: Math.max(...qs.map((q) => q.value)) };
  const q = qs[0];
  if (q.approx === 'upper') return { lo: 0, hi: q.value };
  if (q.approx === 'lower') return { lo: q.value, hi: Infinity };
  if (/\b(?:fixed|exactly|strict(?:ly)?|firm)\b/i.test(text)) return { lo: q.value, hi: q.value };
  if (/\b(?:under|below|less than|upto|up to|the most|at most|max(?:imum)?|tak)\b/i.test(text)) return { lo: 0, hi: q.value };
  if (/\b(?:above|over|more than)\b/i.test(text)) return { lo: q.value, hi: Infinity };
  return { lo: q.value * 0.8, hi: q.value * 1.2 };
}

function countInterval(text: string, unit: RegExp): Interval | null {
  const qs = findCounts(text).filter((q) => unit.test(q.unit ?? ''));
  if (!qs.length) return null;
  const q = qs[0];
  return { lo: q.value, hi: q.max ?? q.value };
}

/** Does the answer contradict a number the client wrote in the message for this decision? */
export function findConflict(slot: SlotTemplate, answer: string, items: BriefItem[]): string | undefined {
  const evidence = items.filter((i) => i.slot === slot.id && i.source === 'rules' && i.quote);
  for (const e of evidence) {
    const quote = e.quote!.text;
    if (slot.id === 'budget') {
      const m = findMoney(quote)[0];
      const a = moneyInterval(answer);
      if (m && a && (m.value < a.lo * 0.8 || m.value > a.hi * 1.25)) return quote;
    } else if (slot.unit) {
      const unit = new RegExp(`^(?:${slot.unit})`, 'i');
      const m = countInterval(quote, unit);
      const a = countInterval(answer, unit);
      if (m && a && (m.hi < a.lo || m.lo > a.hi)) return quote;
    }
  }
  return undefined;
}

export function classifyAnswer(slot: SlotTemplate, answer: string, offered: string[], items: BriefItem[]): AnswerClass {
  const v = answer.trim();
  if (DELEGATION_RE.test(v)) return { kind: 'delegated' };
  const conflict = findConflict(slot, v, items);
  if (conflict) return { kind: 'conflict', messageQuote: conflict };
  const isOffered = offered.some((o) => o.toLowerCase() === v.toLowerCase()) || v.split(/\s*,\s*/).every((p) => offered.some((o) => o.toLowerCase() === p.toLowerCase()));
  if (!isOffered) {
    const hits = scanVagueness(v);
    const hedged = /\b(?:ish|maybe|probably|around|approx(?:imately)?|roughly|aas ?paas|lagbhag|sometime|kabhi|depends|we'?ll see)\b/i.test(v);
    if (hits.length || hedged) return { kind: 'vague', readings: hits[0]?.readings ?? substantive(slot.question.options) };
  }
  return { kind: 'clear' };
}

/** Strip "Yes — " from a confirmation answer so the recorded value is the term itself. */
export function stripConfirmation(answer: string): string {
  return answer.replace(/^yes\s*[—–-]\s*/i, '').trim();
}

export interface DraftContext {
  /** Texts already sent to the client for this decision. */
  asked: string[];
  /** Decisions currently in the plan. */
  planIds: Set<string>;
  activated: Set<string>;
  /** Open decisions (for the dependents term). */
  openSlots: Set<string>;
}

/** v2 drafting: conflict → follow-up → standard-term confirmation → decide, never repeating wording. */
export function draftQuestionV2(tpl: ProjectTemplate, slot: SlotTemplate, state: SlotState, items: BriefItem[], ctx: DraftContext): Question {
  const mine = items.filter((i) => i.slot === slot.id);
  const conflict = mine.find((i) => i.status === 'unclear' && i.note?.startsWith('conflict:'));
  const vagueAnswer = mine.find((i) => i.status === 'unclear' && i.note === 'answer-vague');
  const proposed = mine.find((i) => i.status === 'assumption' && i.source === 'agent' && i.note === 'standard');
  // Client memory (docs/CLIENTS.md): a term agreed with this client before, proposed for this project.
  const remembered = mine.find((i) => i.status === 'assumption' && i.memory);
  const unclearRule = mine.find((i) => i.status === 'unclear' && i.quote && !i.note?.startsWith('clarified'));
  let kind: NonNullable<Question['kind']> = 'decide';
  let text = slot.question.missing;
  let options = [...slot.question.options];
  let multi = Boolean(slot.question.multi);
  let about: string | undefined;

  if (conflict) {
    kind = 'conflict';
    const said = conflict.note!.slice('conflict:'.length);
    const answered = conflict.answerRef?.answer ?? '';
    text = `Earlier you wrote "${said}", then answered "${answered}". Which one should I use?`;
    options = [said, answered];
    multi = false;
  } else if (vagueAnswer) {
    kind = 'followup';
    about = vagueAnswer.answerRef?.answer;
    text = `You answered "${about}". Which fits best?`;
    options = vagueAnswer.readings && vagueAnswer.readings.length >= 2 ? [...vagueAnswer.readings] : substantive(slot.question.options);
    multi = false;
  } else if (remembered) {
    kind = 'confirm';
    const value = remembered.label.replace(/^[^:]{1,40}:\s*/, '');
    text = `Last time we agreed "${value}". Same for this project?`;
    options = [`Yes — ${value}`, ...slot.question.options.filter((o) => o !== value)];
    multi = false;
  } else if (proposed && slot.standard) {
    kind = 'confirm';
    text = `I'll plan for "${slot.standard}". Is that OK?`;
    options = [`Yes — ${slot.standard}`, ...slot.question.options.filter((o) => o !== slot.standard)];
    multi = false;
  } else if (state.status === 'unclear' && unclearRule) {
    about = unclearRule.quote!.text;
    const t = unclearRule.note === 'loophole' || unclearRule.note === 'choice' ? undefined : slot.question.unclear;
    text = t ? t.replace('{quote}', about) : `You wrote "${about}". Which fits best?`;
    if (unclearRule.readings && unclearRule.readings.length >= 2) {
      options = [...unclearRule.readings];
      multi = false;
    }
  }

  // Never offer what the client already gave (ClarifyGPT): drop known features from multi-select.
  if (kind === 'decide' && multi) {
    const known = new Set(mine.filter((i) => i.status === 'confirmed' && i.key).map((i) => i.key!));
    const kept = options.filter((o) => {
      const key = featureKeyOf(o);
      return !(key && known.has(key));
    });
    if (kept.length < options.length) {
      options = [...kept, NOTHING_ELSE];
      text = `Anything else the ${tpl.noun} must do? Pick all that apply.`;
    }
  }
  // Always leave a way to say "I don't know" that still moves the brief.
  if (kind !== 'conflict' && !multi && !options.some((o) => META_OPTION.test(o))) options.push(SUGGEST_OPTION);

  // Never send the same words twice.
  if (ctx.asked.includes(text)) text = `Quick follow-up: ${text}`;

  const openDependents = (slot.dependents ?? []).filter((d) => ctx.openSlots.has(d)).length;
  const look = kind === 'decide' ? lookahead(tpl, slot, options, ctx.planIds, ctx.activated) : { value: 0, unlocks: [] as string[] };
  const v = valueOf(tpl, slot, options, multi, openDependents, look.value);
  // Repair questions settle a decision the client already engaged with: keep them above the bar.
  const score = kind === 'decide' ? v.score : Math.max(v.score, MIN_VALUE + 1);
  return {
    id: uid('q'),
    slot: slot.id,
    text,
    options,
    multi,
    why: slot.why,
    impacts: slot.impacts,
    score: Math.round(score * 100) / 100,
    scoreParts: v.parts,
    status: 'proposed',
    about,
    kind,
    reason: reasonText(slot, options, look.unlocks, kind),
  };
}
