// Quantities in client messages (money, durations, counts, dates) and the
// Number Guard (FR-7): a number in an item's label must appear, with the same
// value, in the quote it cites; an approximate quote cannot back an exact label.
import { AROUND_AFTER, AROUND_BEFORE, BUDGET_WORDS, INDIC_DATE_RE, INDIC_DURATION_RE, INDIC_MULT_RE, INDIC_NUM, INDIC_NUM_RE, INDIC_UNITS, indicMult, RUPEE_WORDS, UPTO_AFTER } from './lexicon/indic';
import type { Span } from './types';

export type QuantityKind = 'money' | 'duration' | 'count' | 'date' | 'number';
export type Approx = 'around' | 'upper' | 'lower' | null;

export interface Quantity {
  kind: QuantityKind;
  /** Rupees for money, days for durations, the count for counts. Dates have NaN. */
  value: number;
  /** Upper end of a range ("2-4 weeks"), same unit as value. */
  max?: number;
  unit?: string;
  approx: Approx;
  text: string;
  span: Span;
}

const WORD_NUM: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  ek: 1,
  two: 2,
  do: 2,
  'a couple of': 2,
  'couple of': 2,
  three: 3,
  teen: 3,
  das: 10,
  pandrah: 15,
  four: 4,
  char: 4,
  five: 5,
  paanch: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
};
const WORD_NUM_RE = '(?:a couple of|couple of|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|ek|teen|paanch|das|pandrah|(?:do|char)(?=\\s+(?:din|hafte|hafta|mahine|mahina)\\b)|an?)';
const NUM = String.raw`\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?`;

const MULT: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  hazaar: 1e3,
  hazar: 1e3,
  hajar: 1e3,
  l: 1e5,
  lac: 1e5,
  lacs: 1e5,
  lakh: 1e5,
  lakhs: 1e5,
  cr: 1e7,
  crore: 1e7,
  crores: 1e7,
};
const MULT_RE = 'k|thousand|hazaar|hazar|hajar|lakhs?|lacs?|l|crores?|cr';

const MONEY_RE = new RegExp(
  String.raw`(?:(₹|rs\.?|inr|rupees?|\$|usd)\s*)?(${NUM})\s*(${MULT_RE})?\b\s*(\/-|rupees?|rs\b\.?|inr|bucks|dollars?|usd)?`,
  'gi',
);

const DURATION_UNITS: Record<string, number> = {
  hour: 1 / 24,
  hours: 1 / 24,
  hr: 1 / 24,
  hrs: 1 / 24,
  day: 1,
  days: 1,
  din: 1,
  dino: 1,
  week: 7,
  weeks: 7,
  hafta: 7,
  hafte: 7,
  month: 30,
  months: 30,
  mahina: 30,
  mahine: 30,
  year: 365,
  years: 365,
};
const DURATION_RE = new RegExp(
  String.raw`\b(${NUM}|${WORD_NUM_RE})(?![a-z])(?:\s*(?:-|–|to)\s*(${NUM}))?\s*(hours?|hrs?|days?|din|dino|weeks?|hafte|hafta|months?|mahine|mahina|years?)\b`,
  'gi',
);

const COUNT_UNITS =
  'pages?|screens?|logos?|concepts?|options?|variations?|revisions?|rounds?|posts?|designs?|banners?|posters?|products?|items?|sections?|languages?|videos?|reels?|stories|flyers?|cards?|templates?|users?|branches?|outlets?|locations?';
const COUNT_RE = new RegExp(
  String.raw`\b(${NUM}|${WORD_NUM_RE})(?![a-z])(?:\s*(?:-|–|to)\s*(${NUM}))?\s*(?:(?!\d)[a-z]+\s)?(${COUNT_UNITS})\b`,
  'gi',
);

const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const DATE_RES: RegExp[] = [
  new RegExp(String.raw`\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:${MONTHS})\b(?:\s+\d{4})?`, 'gi'),
  new RegExp(String.raw`\b(?:${MONTHS})\s+\d{1,2}(?:st|nd|rd|th)?\b(?:,?\s+\d{4})?`, 'gi'),
  // "by March end", "before February", "in March" (not "in may" as a verb: the month needs a cue)
  new RegExp(String.raw`\b(?:by|before|till|until|in)\s+(?:the\s+)?(?:end\s+of\s+|mid[- ])?(?:${MONTHS})(?:[- ]end)?\b(?!\s+\d)`, 'gi'),
  new RegExp(String.raw`\b(?:${MONTHS})(?:[- ]end\b(?:\s+tak\b)?|\s+(?:ke\s+(?:end|ant)\s+)?tak\b)`, 'gi'),
  /\b(?:is|agle|iss)\s+(?:mahine|hafte|month|week)(?:\s+ke\s+(?:end|ant|aakhir))?(?:\s+tak)?\b/gi,
  // "12/01" or "12/01/2027" or "12-01-2027"; a bare "2-3" is a range, not a date.
  /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g,
  /\b\d{1,2}-\d{1,2}-\d{2,4}\b/g,
  /\b(?:by|before|on|till|until)\s+(?:this\s+|next\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi,
  /\b(?:tomorrow|day after tomorrow|next week|next month|this week|this month|this weekend|end of (?:the )?(?:week|month)|month[- ]end|kal tak|parso)\b/gi,
  /\b(?:before|by)\s+(?:diwali|holi|eid|christmas|new year|pongal|onam|navratri|durga puja|ganesh chaturthi|raksha bandhan|valentine'?s day|the wedding|our launch|the launch|the opening|the event)\b/gi,
];

const APPROX_BEFORE: [RegExp, Approx][] = [
  [/(?:around|approx\.?|approximately|about|roughly|nearly|close to|~|lagbhag|takriban|almost|somewhere around|in the range of)\s*$/i, 'around'],
  [/(?:under|below|less than|within|upto|up to|max(?:imum)?|not more than|at most|no more than|maximum of)\s*$/i, 'upper'],
  [/(?:at least|minimum|min\.?|more than|above|over|atleast)\s*$/i, 'lower'],
];
const APPROX_AFTER: [RegExp, Approx][] = [
  [/^\s*(?:-?ish|or so|approx\.?|odd|ke aas ?paas|ke around)\b/i, 'around'],
  [/^\s*(?:max\.?|maximum|tak|ke andar|or less|at most)\b/i, 'upper'],
  [/^\s*(?:\+|or more|plus|minimum)/i, 'lower'],
];

function toNumber(raw: string): number {
  const w = WORD_NUM[raw.toLowerCase()];
  if (w !== undefined) return w;
  return Number(raw.replace(/,/g, ''));
}

const INDIC_APPROX: [RegExp, Approx][] = [[new RegExp(String.raw`^\s*(?:${UPTO_AFTER})(?![\p{L}\p{M}])`, 'iu'), 'upper'], [new RegExp(String.raw`^\s*(?:${AROUND_AFTER})(?![\p{L}\p{M}])`, 'iu'), 'around']];
const INDIC_AROUND = new RegExp(String.raw`(?:${AROUND_BEFORE})\s*$`, 'iu');

function approxAround(text: string, span: Span): Approx {
  const before = text.slice(Math.max(0, span.start - 24), span.start);
  for (const [re, a] of APPROX_BEFORE) if (re.test(before)) return a;
  const after = text.slice(span.end, span.end + 16);
  for (const [re, a] of [...APPROX_AFTER, ...INDIC_APPROX]) if (re.test(after)) return a;
  if (INDIC_AROUND.test(before)) return 'around';
  return null;
}

// Same line only: in a chat or a screenshot, the next line is a new message ("30k\nCustomers should pay…").
const NOT_MONEY_AFTER = /^[ \t]*(?:followers|users|views|visitors|customers|people|members|downloads|products|items|orders|likes|subscribers|pages|photos|km|kg|sq\.?\s?ft|%)/i;
const MONEY_CONTEXT = /(?<![a-z])(?:budget|price|cost|pay|paying|rate|charge|fees?|quote|amount|spend|rs|inr|₹|rupees|paise|kharcha|paisa|bajat)\W*(?:\w+\W+){0,4}$/i;

/** Amounts written in words: "pachas hazaar", "thirty thousand", "one lakh". */
const MONEY_WORDS: Record<string, number> = {
  one: 1, ek: 1, two: 2, do: 2, three: 3, teen: 3, four: 4, char: 4, five: 5, paanch: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, das: 10, twelve: 12, fifteen: 15, pandrah: 15, twenty: 20, bees: 20, 'twenty five': 25, pachees: 25, pachis: 25, thirty: 30, tees: 30,
  'thirty five': 35, forty: 40, chalis: 40, chaalis: 40, 'forty five': 45, fifty: 50, pachas: 50, pachaas: 50, sixty: 60, saath: 60, seventy: 70, sattar: 70, eighty: 80, assi: 80, ninety: 90, nabbe: 90,
};
const MONEY_WORD_RE = new RegExp(String.raw`(?<![a-z])(${Object.keys(MONEY_WORDS).sort((a, b) => b.length - a.length).join('|')})[\s-]+(thousand|hazaar|hazar|hajar|lakhs?|lacs?|crores?)\b(?:\s*(rupees?|rs\b\.?|inr))?`, 'gi');

/** A plain number is a budget only right after a money word: "budget 5000", "budget is 25000 fixed". */
const PLAIN_RE = new RegExp(String.raw`(?<![a-z])(?:budget|bajat|price|cost|fees?|pay|quote|spend|kharcha)\b[^\d\n.!?,;]{0,24}?(?<![\d.,])(${NUM})(?![\d,.]*\d)(?!\s*(?:${MULT_RE}|rupees?|rs|inr|bucks|dollars?|usd)\b|\s*\/-|\s*%)`, 'gi');
const NOT_MONEY_UNIT = /^[ \t]*(?:-|to|or)?[ \t]*\d*[ \t]*(?:days?|weeks?|months?|years?|hours?|din|hafte|mahine|times?|parts?|installments?|st\b|nd\b|rd\b|th\b)/i;

function wordMoney(text: string, anyContext = false): Quantity[] {
  const out: Quantity[] = [];
  for (const m of text.matchAll(MONEY_WORD_RE)) {
    const span = { start: m.index!, end: m.index! + m[0].length };
    if (NOT_MONEY_AFTER.test(text.slice(span.end, span.end + 20))) continue;
    if (!anyContext && !m[3] && !MONEY_CONTEXT.test(text.slice(Math.max(0, span.start - 40), span.start))) continue;
    out.push({ kind: 'money', value: MONEY_WORDS[m[1].toLowerCase()] * (MULT[m[2].toLowerCase()] ?? 1), unit: 'INR', approx: approxAround(text, span), text: m[0], span });
  }
  return out;
}

/** "25 aayiram", "oka laksha", "20 ಸಾವಿರ", "3000 roopa": the unit or the currency word says it is money. */
const INDIC_MONEY_RE = new RegExp(String.raw`(?<![\p{L}\p{M}\p{N}.,])(?:(${NUM}|${INDIC_NUM_RE})\s*(${INDIC_MULT_RE})(?:\s*(?:${RUPEE_WORDS}))?|(${NUM})\s*(?:${RUPEE_WORDS}))(?![\p{L}\p{M}\p{N}])`, 'giu');
const INDIC_CONTEXT = new RegExp(String.raw`(?:budget|${BUDGET_WORDS})[^\p{L}\p{M}]*(?:[\p{L}\p{M}]+[^\p{L}\p{M}]+){0,3}$`, 'iu');

function indicMoney(text: string): Quantity[] {
  const out: Quantity[] = [];
  for (const m of text.matchAll(INDIC_MONEY_RE)) {
    const span = { start: m.index!, end: m.index! + m[0].length };
    if (NOT_MONEY_AFTER.test(text.slice(span.end, span.end + 20))) continue;
    const num = m[1] ?? m[3];
    const n = /\d/.test(num) ? toNumber(num) : INDIC_NUM[num.toLowerCase()];
    // A bare "20 velu" needs a budget word before it; with a currency word it stands alone.
    const currency = m[3] !== undefined || new RegExp(RUPEE_WORDS, 'iu').test(m[0]);
    if (!currency && approxAround(text, span) !== 'upper' && !INDIC_CONTEXT.test(text.slice(Math.max(0, span.start - 40), span.start))) continue;
    out.push({ kind: 'money', value: n * (m[2] ? indicMult(m[2]) : 1), unit: 'INR', approx: approxAround(text, span), text: m[0], span });
  }
  return out;
}

function plainMoney(text: string): Quantity[] {
  const out: Quantity[] = [];
  for (const m of text.matchAll(PLAIN_RE)) {
    const value = toNumber(m[1]);
    const end = m.index! + m[0].length;
    const span = { start: end - m[1].length, end };
    const after = text.slice(end, end + 20);
    if (!(value >= 500) || NOT_MONEY_AFTER.test(after) || NOT_MONEY_UNIT.test(after)) continue;
    out.push({ kind: 'money', value, unit: 'INR', approx: approxAround(text, span), text: m[1], span });
  }
  // "3500 budget", "8000 ka budget"
  for (const m of text.matchAll(new RegExp(String.raw`(?<![\w.,])(${NUM})(?=\s*(?:ka |max )?budget\b)`, 'gi'))) {
    const span = { start: m.index!, end: m.index! + m[0].length };
    if (toNumber(m[1]) >= 500) out.push({ kind: 'money', value: toNumber(m[1]), unit: 'INR', approx: approxAround(text, span), text: m[0], span });
  }
  return out;
}

export function findMoney(text: string): Quantity[] {
  const out: Quantity[] = [];
  for (const m of text.matchAll(MONEY_RE)) {
    const [whole, cur, num, mult, suffix] = m;
    const start = m.index!;
    let end = start + whole.length;
    while (end > start && /\s/.test(text[end - 1])) end--;
    const hasCurrency = Boolean(cur || suffix);
    const after = text.slice(end, end + 20);
    if (NOT_MONEY_AFTER.test(after)) continue;
    const before = text.slice(Math.max(0, start - 40), start);
    // "4k budget", "30k ka budget hai": the money word can also follow the amount.
    const inContext = MONEY_CONTEXT.test(before) || /^\s*(?:ka |is (?:my |our |the )?|max )?budget\b/i.test(after);
    if (!hasCurrency && !(mult && inContext) && !(mult && /k|lakh|lac|crore|cr/i.test(mult) && inContext)) {
      if (!(mult && /^(k|lakhs?|lacs?|crores?|cr)$/i.test(mult) && inContext)) continue;
    }
    const factor = mult ? MULT[mult.toLowerCase()] ?? 1 : 1;
    const value = toNumber(num) * factor;
    if (!Number.isFinite(value) || value <= 0) continue;
    const span = { start, end };
    const isDollar = /\$|usd|dollar|bucks/i.test((cur ?? '') + (suffix ?? ''));
    out.push({
      kind: 'money',
      value,
      unit: isDollar ? 'USD' : 'INR',
      approx: approxAround(text, span),
      text: text.slice(start, end),
      span,
    });
  }
  for (const q of [...indicMoney(text), ...wordMoney(text), ...plainMoney(text)]) if (!out.some((o) => o.span.start < q.span.end && q.span.start < o.span.end)) out.push(q);
  return out.sort((a, b) => a.span.start - b.span.start);
}

/**
 * Budget mentions: findMoney, with the two ends of a range joined ("20k to 30k", "1-1.5 lakh"), and
 * amounts with no money word near them marked `bare` ("15k." on its own line).
 */
export function findBudgets(text: string): (Quantity & { bare?: boolean })[] {
  const out: (Quantity & { bare?: boolean })[] = [];
  for (const q of findMoney(text)) {
    const prev = out.at(-1);
    if (prev && prev.max === undefined && q.value > prev.value && /^\s*(?:-|–|to|se)\s*$/i.test(text.slice(prev.span.end, q.span.start))) {
      out[out.length - 1] = { ...prev, max: q.value, text: text.slice(prev.span.start, q.span.end), span: { start: prev.span.start, end: q.span.end } };
      continue;
    }
    // "1-1.5 lakh": the first number takes the second one's unit.
    const low = text.slice(Math.max(0, q.span.start - 14), q.span.start).match(new RegExp(String.raw`(?<![\d.,])(${NUM})\s*(?:-|–|to|se)\s*$`, 'i'));
    const unit = q.text.match(new RegExp(String.raw`(${MULT_RE})\b`, 'i'));
    if (low && unit) {
      const lo = toNumber(low[1]) * (MULT[unit[1].toLowerCase()] ?? 1);
      if (lo < q.value) {
        const start = q.span.start - low[0].length;
        out.push({ ...q, value: lo, max: q.value, text: text.slice(start, q.span.end), span: { start, end: q.span.end } });
        continue;
      }
    }
    out.push(q);
  }
  for (const m of text.matchAll(new RegExp(String.raw`(?<![\w.,])(${NUM})\s*(k|thousand|hazaar|hazar|lakhs?|lacs?)\b`, 'gi'))) {
    const span = { start: m.index!, end: m.index! + m[0].length };
    if (out.some((o) => o.span.start < span.end && span.start < o.span.end) || NOT_MONEY_AFTER.test(text.slice(span.end, span.end + 20))) continue;
    out.push({ kind: 'money', value: toNumber(m[1]) * (MULT[m[2].toLowerCase()] ?? 1), unit: 'INR', approx: approxAround(text, span), text: m[0], span, bare: true });
  }
  return out;
}

export function findDurations(text: string): Quantity[] {
  const out: Quantity[] = [];
  for (const m of text.matchAll(DURATION_RE)) {
    const [whole, a, b, unit] = m;
    const per = DURATION_UNITS[unit.toLowerCase()] ?? 1;
    const span = { start: m.index!, end: m.index! + whole.length };
    out.push({
      kind: 'duration',
      value: toNumber(a) * per,
      max: b ? toNumber(b) * per : undefined,
      unit: 'days',
      approx: approxAround(text, span),
      text: whole,
      span,
    });
  }
  for (const m of text.matchAll(INDIC_DURATION_RE)) {
    const span = { start: m.index!, end: m.index! + m[0].length };
    if (out.some((q) => q.span.start < span.end && span.start < q.span.end)) continue;
    const per = INDIC_UNITS.find(([re]) => re.test(m[3]))?.[1] ?? 1;
    const n = /\d/.test(m[1]) ? Number(m[1]) : INDIC_NUM[m[1].toLowerCase()];
    out.push({ kind: 'duration', value: n * per, max: m[2] ? Number(m[2]) * per : undefined, unit: 'days', approx: approxAround(text, span), text: m[0], span });
  }
  return out;
}

export function findCounts(text: string): Quantity[] {
  const out: Quantity[] = [];
  for (const m of text.matchAll(COUNT_RE)) {
    const [whole, a, b, unit] = m;
    const span = { start: m.index!, end: m.index! + whole.length };
    out.push({
      kind: 'count',
      value: toNumber(a),
      max: b ? toNumber(b) : undefined,
      unit: unit.toLowerCase().replace(/s$/, ''),
      approx: approxAround(text, span),
      text: whole,
      span,
    });
  }
  return out;
}

export function findDates(text: string): Quantity[] {
  const out: Quantity[] = [];
  for (const re of DATE_RES) {
    for (const m of text.matchAll(re)) {
      const span = { start: m.index!, end: m.index! + m[0].length };
      if (out.some((q) => q.span.start < span.end && span.start < q.span.end)) continue;
      out.push({ kind: 'date', value: NaN, approx: approxAround(text, span), text: m[0], span });
    }
  }
  for (const m of text.matchAll(INDIC_DATE_RE)) {
    const span = { start: m.index!, end: m.index! + m[0].length };
    if (!out.some((q) => q.span.start < span.end && span.start < q.span.end)) out.push({ kind: 'date', value: NaN, approx: null, text: m[0], span });
  }
  return out;
}

/** Every bare number (used by Number Guard on labels). */
function findBareNumbers(text: string): Quantity[] {
  const out: Quantity[] = [];
  for (const m of text.matchAll(new RegExp(String.raw`(?<![\w.])(${NUM})(?:\s*(${MULT_RE})\b)?`, 'gi'))) {
    const factor = m[2] ? MULT[m[2].toLowerCase()] ?? 1 : 1;
    const span = { start: m.index!, end: m.index! + m[0].length };
    out.push({ kind: 'number', value: toNumber(m[1]) * factor, approx: null, text: m[0], span });
  }
  return out;
}

export function findQuantities(text: string): Quantity[] {
  const all = [...findMoney(text), ...findDurations(text), ...findCounts(text), ...findDates(text)];
  return all.sort((a, b) => a.span.start - b.span.start);
}

function values(q: Quantity): number[] {
  return q.max !== undefined ? [q.value, q.max] : [q.value];
}

/** All numeric values a text states, under every interpretation we parse. */
function numericValues(text: string): { value: number; approx: Approx }[] {
  const out: { value: number; approx: Approx }[] = [];
  for (const q of [...findMoney(text), ...findDurations(text), ...findCounts(text)]) {
    for (const v of values(q)) out.push({ value: v, approx: q.approx });
  }
  for (const m of text.matchAll(INDIC_MONEY_RE)) {
    const num = m[1] ?? m[3];
    out.push({ value: (/\d/.test(num) ? toNumber(num) : INDIC_NUM[num.toLowerCase()]) * (m[2] ? indicMult(m[2]) : 1), approx: null });
  }
  for (const q of wordMoney(text, true)) out.push({ value: q.value, approx: q.approx });
  for (const q of findBareNumbers(text)) out.push({ value: q.value, approx: approxAround(text, q.span) });
  // Durations also count in their own unit ("2 weeks" backs "2").
  for (const m of text.matchAll(DURATION_RE)) {
    out.push({ value: toNumber(m[1]), approx: null });
    if (m[2]) out.push({ value: toNumber(m[2]), approx: null });
  }
  return out;
}

export interface GuardResult {
  ok: boolean;
  problems: string[];
}

const LABEL_HEDGE = /\b(?:around|approx|approximately|about|roughly|nearly|lagbhag|up to|upto|under|below|max|maximum|at least|minimum|range|~)\b|~/i;

/**
 * Number Guard: every number in `label` must be stated in `quote` with the same value,
 * and if the quote hedges that number ("around 25k") the label must hedge it too.
 */
export function numberGuard(label: string, quote: string): GuardResult {
  const problems: string[] = [];
  const labelNums = numericValues(label);
  if (labelNums.length === 0) return { ok: true, problems };
  const quoteNums = numericValues(quote);
  const seen = new Set<number>();
  for (const ln of labelNums) {
    if (seen.has(ln.value)) continue;
    seen.add(ln.value);
    const match = quoteNums.find((qn) => Math.abs(qn.value - ln.value) < 1e-6);
    if (!match) {
      problems.push(`"${formatValue(ln.value)}" is not in the client's words`);
      continue;
    }
    if (match.approx === 'around' && !LABEL_HEDGE.test(label)) {
      problems.push(`the client said this number approximately; the label states it as exact`);
    }
  }
  return { ok: problems.length === 0, problems };
}

function formatValue(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

/** Indian-style short money label: 25000 -> ₹25k, 150000 -> ₹1.5 lakh. */
export function formatMoney(value: number, unit = 'INR'): string {
  if (unit === 'USD') return `$${value.toLocaleString('en-US')}`;
  if (value >= 1e7) return `₹${trim(value / 1e7)} crore`;
  if (value >= 1e5) return `₹${trim(value / 1e5)} lakh`;
  if (value >= 1e3) return `₹${trim(value / 1e3)}k`;
  return `₹${value}`;
}

function trim(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}
