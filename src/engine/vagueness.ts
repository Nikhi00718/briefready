// Vagueness Lens scan (FR-5) and Risk Radar scan (FR-29) with suppression rules
// taken from Femmer et al.: a word next to an absolute number is not vague
// (e.g. "within 2 weeks", "a few: 3 pages"), and findings are located spans.
import { compile, RISKS, VAGUE } from './lexicon/vague';
import { findCounts, findDates, findDurations } from './numbers';
import { overlaps, sentences } from './text';
import type { Span, VagueHit } from './types';

export interface RiskHit {
  id: string;
  term: string;
  span: Span;
  slot: string;
  risk: string;
  safer: string;
}

const COMPILED = VAGUE.map((e) => ({ entry: e, re: compile(e.pattern) }));
const COMPILED_RISKS = RISKS.map((r) => ({ entry: r, re: compile(r.pattern) }));

export function scanVagueness(text: string, exclude: Span[] = []): VagueHit[] {
  const hits: VagueHit[] = [];
  const sents = sentences(text);
  const concreteTime = [...findDates(text), ...findDurations(text)].filter((q) => q.approx !== 'around');
  const counts = findCounts(text);
  for (const { entry, re } of COMPILED) {
    for (const m of text.matchAll(re)) {
      const span = { start: m.index!, end: m.index! + m[0].length };
      if (exclude.some((x) => overlaps(x, span))) continue;
      if (hits.some((h) => overlaps(h.span, span))) continue;
      const sentence = sents.find((s) => span.start >= s.span.start && span.start < s.span.end);
      // Numbers cancel vagueness: "quickly, within 2 weeks" states the deadline.
      if (entry.category === 'time' && sentence && concreteTime.some((q) => overlaps(q.span, sentence.span))) continue;
      if (entry.id === 'size-few' && counts.some((c) => overlaps(c.span, { start: span.start, end: span.end + 20 }))) continue;
      hits.push({ term: m[0], category: entry.category, span, readings: entry.readings, slot: entry.slot });
    }
  }
  return hits.sort((a, b) => a.span.start - b.span.start);
}

export function scanRisks(text: string): RiskHit[] {
  const out: RiskHit[] = [];
  for (const { entry, re } of COMPILED_RISKS) {
    for (const m of text.matchAll(re)) {
      const span = { start: m.index!, end: m.index! + m[0].length };
      if (out.some((h) => overlaps(h.span, span))) continue;
      out.push({ id: entry.id, term: m[0], span, slot: entry.slot, risk: entry.risk, safer: entry.safer });
    }
  }
  return out.sort((a, b) => a.span.start - b.span.start);
}

export function vagueWhy(category: VagueHit['category']): string {
  return VAGUE.find((e) => e.category === category)?.why ?? 'This wording allows more than one reading.';
}
