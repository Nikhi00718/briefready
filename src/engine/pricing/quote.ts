// Live Rupee Quote (docs/QUOTE.md). Turns the brief's decisions into a price range with the
// freelancer's own rates, and says how many rupees of uncertainty each open decision holds.
//
//   total = (base + Σ one-time lines) × (1 + rush% × rush share)
//   open decision  → envelope over its answer options (min .. max)
//   value(q) = width(total) − mean over answers a of width(total | decision = a)
//
// The second line is the expected value of perfect information measured in rupees of quote
// range (Rao & Daumé 2018, EVPI; Kobalczyk et al. 2025, uniform prior over options).
import { featureKeyOf, moneyInterval, stripConfirmation, substantive } from '../agentV2';
import { findCounts, formatMoney } from '../numbers';
import { template } from '../projects';
import type { Brief, BriefItem } from '../types';
import { priceBook } from './books';
import type { Effect, LineState, PriceBook, Qty, Quote, QuoteDriver, QuoteLine, Rate, SlotPrice } from './types';

type Range = [number, number];

interface Part {
  one: Range;
  monthly: Range;
  rush: Range;
  detail: string[];
}

const ZERO: Part = { one: [0, 0], monthly: [0, 0], rush: [0, 0], detail: [] };

const asRange = (q: Qty): Range => (typeof q === 'number' ? [q, q] : [q[0], q[1]]);
const fmtQty = (r: Range) => (r[0] === r[1] ? `${r[0]}` : `${r[0]}–${r[1]}`);
export const fmtRange = (r: Range) => (Math.round(r[0]) === Math.round(r[1]) ? formatMoney(round(r[0])) : `${formatMoney(round(r[0]))} – ${formatMoney(round(r[1]))}`);
const round = (n: number) => Math.round(n / 100) * 100;

/** The book's rates with the freelancer's own amounts applied. */
export function ratesFor(book: PriceBook, overrides?: Record<string, number>): Map<string, Rate> {
  return new Map(book.rates.map((r) => [r.id, overrides && Number.isFinite(overrides[r.id]) ? { ...r, amount: Math.max(0, overrides[r.id]) } : r]));
}

function evalEffect(e: Effect, rates: Map<string, Rate>, skip: Set<string>): Part {
  const part: Part = { one: [0, 0], monthly: [0, 0], rush: e.rush === undefined ? [0, 0] : asRange(e.rush), detail: [] };
  for (const l of e.lines ?? []) {
    const r = rates.get(l.rate);
    if (!r || skip.has(l.rate)) continue;
    const q = asRange(l.qty);
    part.one[0] += q[0] * r.amount;
    part.one[1] += q[1] * r.amount;
    const unitWord = r.unit === 'per page' ? 'page' : r.unit === 'per post' ? 'post' : '';
    part.detail.push(`${fmtQty(q)} × ${r.label} (${formatMoney(r.amount)}${unitWord ? ` per ${unitWord}` : ''}${r.atCost ? ', at cost' : ''})`);
  }
  for (const l of e.monthly ?? []) {
    const r = rates.get(l.rate);
    if (!r) continue;
    const q = asRange(l.qty);
    part.monthly[0] += q[0] * r.amount;
    part.monthly[1] += q[1] * r.amount;
    part.detail.push(`${r.label}: ${formatMoney(r.amount)} per month`);
  }
  if (e.rush !== undefined && asRange(e.rush)[1] > 0) part.detail.push('Rush surcharge applies');
  return part;
}

function sumParts(parts: Part[]): Part {
  return parts.reduce<Part>(
    (a, p) => ({
      one: [a.one[0] + p.one[0], a.one[1] + p.one[1]],
      monthly: [a.monthly[0] + p.monthly[0], a.monthly[1] + p.monthly[1]],
      rush: [Math.max(a.rush[0], p.rush[0]), Math.max(a.rush[1], p.rush[1])],
      detail: [...a.detail, ...p.detail],
    }),
    { ...ZERO, detail: [] },
  );
}

/** min .. max over the possible answers of an open decision. */
function envelope(parts: Part[]): Part {
  if (!parts.length) return { ...ZERO, detail: [] };
  return {
    one: [Math.min(...parts.map((p) => p.one[0])), Math.max(...parts.map((p) => p.one[1]))],
    monthly: [Math.min(...parts.map((p) => p.monthly[0])), Math.max(...parts.map((p) => p.monthly[1]))],
    rush: [Math.min(...parts.map((p) => p.rush[0])), Math.max(...parts.map((p) => p.rush[1]))],
    detail: [],
  };
}

function totalOf(base: number, parts: Part[], rushPct: number): Range {
  const s = sumParts(parts);
  return [(base + s.one[0]) * (1 + (rushPct / 100) * s.rush[0]), (base + s.one[1]) * (1 + (rushPct / 100) * s.rush[1])];
}

const width = (r: Range) => r[1] - r[0];

/** Options of the template question that the book knows about (meta options like "Please suggest" excluded). */
function optionsOf(brief: Brief, sp: SlotPrice): string[] {
  const slot = template(brief.projectType).slots.find((s) => s.id === sp.slot);
  return substantive(slot?.question.options ?? Object.keys(sp.options));
}

function matchOption(text: string, options: string[]): string | undefined {
  const t = stripConfirmation(text).toLowerCase();
  return [...options].sort((a, b) => b.length - a.length).find((o) => t === o.toLowerCase() || t.includes(o.toLowerCase()));
}

/** What a settled item costs, or null when the book cannot read it. */
function resolveItem(sp: SlotPrice, item: BriefItem, options: string[]): Effect | null {
  if (item.key && sp.keys?.[item.key]) return sp.keys[item.key];
  if (item.key && sp.freeKeys?.includes(item.key)) return {};
  const texts = [item.answerRef?.answer, item.quote?.text, item.label].filter((t): t is string => Boolean(t));
  for (const t of texts) {
    const o = matchOption(t, options);
    if (o) return sp.options[o] ?? {};
  }
  for (const t of texts) {
    const parsed = sp.parse?.(stripConfirmation(t));
    if (parsed) return parsed;
  }
  if (sp.multi && item.key && sp.defaultKeyRate) return { lines: [{ rate: sp.defaultKeyRate, qty: 1 }] };
  return null;
}

/** Multi-select answers arrive as "Contact form, Blog"; each picked option is priced. */
/** A count written just before or inside an item's quote: "10 instagram posts" → 10. */
function countNear(original: string, item: BriefItem) {
  if (!item.quote) return undefined;
  const from = Math.max(0, item.quote.span.start - 14);
  const window = original.slice(from, item.quote.span.end);
  return findCounts(window).filter((c) => from + c.span.end >= item.quote!.span.end - 1).pop();
}

function resolveMulti(sp: SlotPrice, items: BriefItem[], options: string[], original: string): { effects: Effect[]; known: Set<string>; unread: number } {
  const effects: Effect[] = [];
  const known = new Set<string>();
  let unread = 0;
  const seenKeys = new Set<string>();
  for (const it of items) {
    if (it.key) {
      if (seenKeys.has(it.key)) continue;
      seenKeys.add(it.key);
      const e = resolveItem(sp, it, options);
      if (!e) {
        unread++;
        continue;
      }
      const n = sp.countFromQuote ? countNear(original, it) : undefined;
      effects.push(n && n.value > 1 ? { ...e, lines: e.lines?.map((l) => ({ ...l, qty: n.max ?? n.value })) } : e);
      for (const o of options) if (featureKeyOf(o) === it.key) known.add(o);
      continue;
    }
    const answer = it.answerRef?.answer ?? '';
    const picked = answer.split(/\s*,\s*/).map((p) => matchOption(p, options)).filter((o): o is string => Boolean(o));
    for (const o of picked) {
      if (known.has(o)) continue;
      const k = featureKeyOf(o);
      if (k && seenKeys.has(k)) continue;
      known.add(o);
      if (k) seenKeys.add(k);
      effects.push(sp.options[o] ?? {});
    }
    if (!picked.length && !/nothing else|none|no\b/i.test(answer)) unread++;
  }
  return { effects, known, unread };
}

function receiptOf(items: BriefItem[]): string | undefined {
  const answer = [...items].reverse().find((i) => i.answerRef);
  const quotes = [...new Set(items.filter((i) => i.quote).map((i) => `"${i.quote!.text}"`))];
  const bits = [...quotes.slice(0, 3)];
  if (answer) bits.push(`answered "${answer.answerRef!.answer}" (round ${answer.answerRef!.round})`);
  return bits.length ? bits.join(' · ') : undefined;
}

interface SlotEval {
  sp: SlotPrice;
  line: QuoteLine;
  part: Part;
  /** For open decisions: the part for each possible answer. */
  outcomes: Part[];
}

/** Rupees for one effect with these rates (used to price change-order lines). */
export function priceEffect(e: Effect, rates: Map<string, Rate>): { lo: number; hi: number; rush: boolean } {
  const p = evalEffect(e, rates, new Set());
  return { lo: p.one[0], hi: p.one[1], rush: p.rush[1] > 0 };
}

/** Build the quote for a brief. Pure; the brief is not changed. */
export function buildQuote(input: Brief): Quote {
  // Work added by approved change orders is priced by the change order, not again by the book.
  const brief: Brief = { ...input, items: input.items.filter((i) => !i.changeOrder) };
  const book = priceBook(brief.projectType);
  const rates = ratesFor(book, brief.rates);
  const rushPct = rates.get('rush')?.amount ?? 0;
  const base = evalEffect({ lines: book.base }, rates, new Set()).one[0];
  const once = new Set<string>();
  const onceRates = new Set(book.rates.filter((r) => r.once).map((r) => r.id));
  const evals: SlotEval[] = [];
  const pending: { sp: SlotPrice; label: string; state: LineState; known: Effect[]; options: string[]; receipt?: string; multiOpen?: Set<string> }[] = [];

  for (const s of brief.slots) {
    const sp = book.slots.find((x) => x.slot === s.id);
    if (!sp) continue;
    const options = optionsOf(brief, sp);
    const items = brief.items.filter((i) => i.slot === s.id && i.status !== 'blocked');
    const confirmed = items.filter((i) => i.status === 'confirmed');
    const assumed = items.filter((i) => i.status === 'assumption');
    const answered = confirmed.filter((i) => i.source === 'client-answer' || i.source === 'you');

    if (sp.multi) {
      const pool = s.status === 'assumed' ? assumed : confirmed;
      const r = resolveMulti(sp, pool, options, brief.original);
      const open = s.status === 'missing' || s.status === 'unclear';
      const state: LineState = open ? 'open' : r.unread ? 'check' : s.status === 'assumed' ? 'assumed' : 'known';
      pending.push({ sp, label: s.label, state, known: r.effects, options, receipt: receiptOf(pool), multiOpen: open ? new Set(options.filter((o) => !r.known.has(o))) : undefined });
      continue;
    }

    if (s.status === 'settled' || s.status === 'assumed') {
      const pool = s.status === 'assumed' ? assumed : answered.length ? [answered[answered.length - 1]] : confirmed;
      const effects = pool.map((i) => resolveItem(sp, i, options));
      const read = effects.filter((e): e is Effect => e !== null);
      if (read.length) {
        const used = pool.filter((_, i) => effects[i] !== null);
        pending.push({ sp, label: s.label, state: s.status === 'assumed' ? 'assumed' : 'known', known: [mergeMax(read)], options, receipt: receiptOf(used) });
        continue;
      }
      if ((sp.settledDefault ?? 'range') === 'zero') {
        pending.push({ sp, label: s.label, state: s.status === 'assumed' ? 'assumed' : 'known', known: [{}], options, receipt: receiptOf(pool) });
        continue;
      }
      pending.push({ sp, label: s.label, state: 'check', known: [], options, receipt: receiptOf(pool) });
      continue;
    }
    pending.push({ sp, label: s.label, state: 'open', known: [], options });
  }

  // Known decisions first, so a once-only rate (copywriting) is charged by the first decision that settles it.
  const order = [...pending].sort((a, b) => Number(a.state === 'open' || a.state === 'check') - Number(b.state === 'open' || b.state === 'check'));
  for (const p of order) {
    const skip = new Set(once);
    let part: Part;
    let outcomes: Part[] = [];
    if (p.sp.multi) {
      const knownPart = sumParts(p.known.map((e) => evalEffect(e, rates, skip)));
      if (p.multiOpen) {
        const extras = [...p.multiOpen].map((o) => evalEffect(p.sp.options[o] ?? {}, rates, skip));
        const all = sumParts([knownPart, ...extras]);
        part = { one: [knownPart.one[0], all.one[1]], monthly: [knownPart.monthly[0], all.monthly[1]], rush: knownPart.rush, detail: knownPart.detail };
        outcomes = [knownPart, ...extras.map((x) => sumParts([knownPart, x]))];
        part.detail = [...knownPart.detail, ...[...p.multiOpen].map((o, i) => `If added — ${o}: ${describe(extras[i], rushPct) || 'no extra cost'}`)];
      } else part = knownPart;
    } else if (p.state === 'open' || p.state === 'check') {
      outcomes = p.options.map((o) => evalEffect(p.sp.options[o] ?? {}, rates, skip));
      part = envelope(outcomes);
      part.detail = p.options
        .map((o, i) => `${o}: ${outcomes[i].one[1] || outcomes[i].monthly[1] || outcomes[i].rush[1] ? describe(outcomes[i], rushPct) : 'no extra cost'}`)
        .slice(0, 6);
    } else {
      part = sumParts(p.known.map((e) => evalEffect(e, rates, skip)));
    }
    if (p.state !== 'open' && p.state !== 'check') {
      for (const e of p.known) for (const l of e.lines ?? []) if (onceRates.has(l.rate) && asRange(l.qty)[0] >= 1) once.add(l.rate);
    }
    evals.push({
      sp: p.sp,
      part,
      outcomes,
      line: {
        slot: p.sp.slot,
        label: p.label,
        state: p.state,
        lo: part.one[0],
        hi: part.one[1],
        monthly: part.monthly,
        rush: part.rush,
        detail: part.detail,
        receipt: p.state === 'open' ? undefined : p.receipt,
      },
    });
  }
  // Show lines in the brief's decision order.
  const slotOrder = new Map(brief.slots.map((s, i) => [s.id, i]));
  evals.sort((a, b) => (slotOrder.get(a.sp.slot) ?? 0) - (slotOrder.get(b.sp.slot) ?? 0));

  const parts = evals.map((e) => e.part);
  const approved = (input.changeOrders ?? []).filter((c) => c.status === 'approved');
  const coSum = approved.reduce((s, c) => s + c.lines.reduce((a, l) => a + l.amount, 0), 0);
  const total0 = totalOf(base, parts, rushPct);
  const total: Range = [total0[0] + coSum, total0[1] + coSum];
  if (approved.length) {
    const signedBy = (c: (typeof approved)[number]) => input.agreements?.find((a) => a.changeOrderId === c.id && a.signed)?.signed?.name;
    evals.push({
      sp: { slot: 'change-orders', options: {} },
      part: { one: [coSum, coSum], monthly: [0, 0], rush: [0, 0], detail: [] },
      outcomes: [],
      line: {
        slot: 'change-orders',
        label: 'Approved change orders',
        state: 'known',
        lo: coSum,
        hi: coSum,
        monthly: [0, 0],
        rush: [0, 0],
        detail: approved.map((c) => `Change order ${c.n}: ${c.lines.map((l) => `${l.label} (${formatMoney(l.amount)})`).join(', ')}`),
        receipt: approved.map((c) => (signedBy(c) ? `approved by ${signedBy(c)}` : 'approved')).join(' · '),
      },
    });
  }
  const sub = sumParts(parts);
  const budget = budgetOf(brief);
  const fit: Quote['fit'] = !budget ? 'unknown' : total[1] <= budget.hi ? 'fits' : total[0] > budget.hi ? 'over' : 'may-exceed';

  const drivers: QuoteDriver[] = [];
  evals.forEach((e, idx) => {
    if (!e.outcomes.length) return;
    const totals = e.outcomes.map((o) => {
      const t = totalOf(base, parts.map((p, j) => (j === idx ? o : p)), rushPct);
      return [t[0] + coSum, t[1] + coSum] as Range;
    });
    const after = totals.reduce((s, t) => s + width(t), 0) / totals.length;
    const rupees = Math.max(0, width(total) - after);
    const decidesBudget = Boolean(budget) && totals.some((t) => t[1] <= budget!.hi) && totals.some((t) => t[0] > budget!.hi);
    drivers.push({ slot: e.sp.slot, label: e.line.label, rupees: round(rupees), decidesBudget });
  });
  // The budget question: when the quote may run past the client's figure, knowing whether that figure is
  // firm is worth the overrun at stake, with even odds of firm or flexible (uniform prior).
  const budgetSlot = brief.slots.find((s) => s.id === 'budget');
  if (budgetSlot && budgetSlot.status !== 'settled' && budget && total[1] > budget.hi) {
    const atRisk = Math.min(width(total), total[1] - budget.hi) * 0.5;
    drivers.push({ slot: 'budget', label: budgetSlot.label, rupees: round(atRisk), decidesBudget: true });
  }
  drivers.sort((a, b) => b.rupees - a.rupees);

  const sample = new Map(book.rates.map((r) => [r.id, r.amount]));
  const customRates = Object.entries(brief.rates ?? {}).some(([k, v]) => sample.has(k) && sample.get(k) !== v);
  return {
    currency: 'INR',
    base,
    lines: evals.map((e) => e.line),
    subtotal: [base + sub.one[0], base + sub.one[1]],
    rushPct,
    rush: sub.rush,
    total,
    monthly: sub.monthly,
    budget,
    fit,
    drivers,
    customRates,
  };
}

function describe(p: Part, rushPct: number): string {
  const bits: string[] = [];
  if (p.one[1]) bits.push(fmtRange(p.one));
  if (p.monthly[1]) bits.push(`${fmtRange(p.monthly)} per month`);
  if (p.rush[1]) bits.push(`+${rushPct}% rush`);
  return bits.join(' + ');
}

/** Union of rate lines; the larger quantity wins (two items naming the same work count once). */
function mergeMax(effects: Effect[]): Effect {
  const lines = new Map<string, Qty>();
  const monthly = new Map<string, Qty>();
  let rush: Qty | undefined;
  for (const e of effects) {
    for (const l of e.lines ?? []) lines.set(l.rate, maxQty(lines.get(l.rate), l.qty));
    for (const l of e.monthly ?? []) monthly.set(l.rate, maxQty(monthly.get(l.rate), l.qty));
    if (e.rush !== undefined) rush = maxQty(rush, e.rush);
  }
  return {
    lines: [...lines].map(([rate, qty]) => ({ rate, qty })),
    monthly: [...monthly].map(([rate, qty]) => ({ rate, qty })),
    rush,
  };
}

function maxQty(a: Qty | undefined, b: Qty): Qty {
  if (a === undefined) return b;
  const ra = asRange(a);
  const rb = asRange(b);
  return [Math.max(ra[0], rb[0]), Math.max(ra[1], rb[1])];
}

/** The client's budget, preferring their latest answer that names an amount over the message. */
function budgetOf(brief: Brief): Quote['budget'] {
  const items = brief.items.filter((i) => i.slot === 'budget' && i.status !== 'blocked');
  const answers = items.filter((i) => i.answerRef && i.status === 'confirmed').reverse();
  const rules = items.filter((i) => i.quote);
  for (const it of [...answers, ...rules]) {
    // The words around the amount in the message ("₹40,000 fixed", "up to 50k") decide how firm it is.
    const around = it.quote ? brief.original.slice(Math.max(0, it.quote.span.start - 16), it.quote.span.end + 12) : undefined;
    for (const text of [it.answerRef?.answer, around, it.label, it.quote?.text]) {
      const iv = text ? moneyInterval(text) : null;
      if (iv && Number.isFinite(iv.hi)) return { lo: iv.lo, hi: iv.hi, text: it.quote?.text ?? it.answerRef?.answer ?? text! };
    }
  }
  return undefined;
}

/** Rupee value of answering a decision, for the agent and the question cards. */
export function rupeeValues(brief: Brief): Map<string, QuoteDriver> {
  return new Map(buildQuote(brief).drivers.map((d) => [d.slot, d]));
}

/** A quote the freelancer can send: price range, what it is based on (with receipts), what is assumed and open. */
export function quoteMessage(brief: Brief, opts: { mask?: (s: string) => string } = {}): string {
  const m = opts.mask ?? ((s: string) => s);
  const q = buildQuote(brief);
  const tpl = template(brief.projectType);
  const book = priceBook(brief.projectType);
  const rates = ratesFor(book, brief.rates);
  const L: string[] = [];
  L.push(`Hi${brief.clientName ? ' ' + brief.clientName : ''}! Here is my quote for your ${tpl.noun}${brief.title ? ` (${brief.title})` : ''}:`);
  L.push('');
  const exact = Math.round(q.total[0] / 100) === Math.round(q.total[1] / 100);
  L.push(`${exact ? 'Price' : 'Estimate'}: ${fmtRange(q.total)}${q.monthly[1] ? ` + ${fmtRange(q.monthly)} per month` : ''}`);
  L.push('');
  const known = q.lines.filter((l) => (l.state === 'known' || l.state === 'assumed') && (l.hi > 0 || l.monthly[1] > 0 || l.rush[1] > 0));
  const baseLines = book.base.map((b) => rates.get(b.rate)).filter((r): r is Rate => Boolean(r));
  if (baseLines.length || known.length) {
    L.push('Based on:');
    for (const r of baseLines) L.push(`• ${r.label}: ${formatMoney(r.amount)}`);
    for (const l of known) {
      const amount = l.hi > 0 ? fmtRange([l.lo, l.hi]) : l.monthly[1] ? `${fmtRange(l.monthly)} per month` : `+${q.rushPct}% rush`;
      L.push(`• ${l.label}: ${amount}${l.receipt ? ` — ${m(l.receipt)}` : ''}${l.state === 'assumed' ? ' (my assumption, tell me if not)' : ''}`);
    }
    L.push('');
  }
  const open = q.drivers.filter((d) => d.rupees > 0).slice(0, 4);
  if (open.length) {
    L.push('The final price depends on:');
    for (const d of open) L.push(`• ${d.label}`);
    L.push('');
  }
  if (brief.scopeFence.length) {
    L.push('Not included unless we agree: ' + brief.scopeFence.slice(0, 4).join('; ') + '.');
    L.push('');
  }
  L.push('Reply "OK" to go ahead, or tell me what to change.');
  return L.join('\n');
}
