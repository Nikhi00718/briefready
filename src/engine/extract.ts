// Rule extraction (FR-4, FR-5, FR-9). Every item is created from a span of the
// client's message, so its receipt exists by construction (ALCE: post-hoc
// citing fails; evidence must come with the fact).
import { CHOICE_TERMS, DESIGN_ITEMS, FEATURES, PAYMENT_METHODS, PLATFORMS, type FeatureEntry } from './lexicon/features';
import { compile, INJECTION } from './lexicon/vague';
import { detectIndic, FOR_WORDS, UPTO_AFTER, INDIC_DURATION_RE, MY_WORDS, NEED_WORDS, NOT_WORDS, SHOP_WORDS } from './lexicon/indic';
import { isNegated } from './negation';
import { findBudgets, findCounts, findDates, findDurations } from './numbers';
import type { ProjectTemplate, SlotTemplate } from './projects/types';
import { capitalise, clauses, matchAll, overlaps, sentences, uid, type Segment } from './text';
import type { BriefItem, NotWanted, PrivacyHit, Span, VagueHit } from './types';
import type { RiskHit } from './vagueness';

export interface ExtractResult {
  items: BriefItem[];
  activated: string[];
  featureKeys: string[];
  notWanted: NotWanted[];
  injection?: { text: string; span: Span };
}

interface Ctx {
  text: string;
  tpl: ProjectTemplate;
  sents: Segment[];
  exclude: Span[];
  items: BriefItem[];
  activated: Set<string>;
  featureKeys: Set<string>;
  notWanted: NotWanted[];
}

function quoteOf(text: string, span: Span) {
  return { text: text.slice(span.start, span.end), span };
}

function add(ctx: Ctx, slot: string, label: string, span: Span, extra: Partial<BriefItem> = {}): BriefItem | null {
  if (ctx.exclude.some((x) => overlaps(x, span))) return null;
  const dup = ctx.items.find((i) => i.slot === slot && i.quote && i.quote.span.start === span.start && i.quote.span.end === span.end);
  if (dup) return null;
  const item: BriefItem = {
    id: uid('it'),
    slot,
    label: label.trim(),
    status: 'confirmed',
    source: 'rules',
    quote: quoteOf(ctx.text, span),
    ...extra,
  };
  ctx.items.push(item);
  return item;
}

function clauseAt(ctx: Ctx, pos: number): Segment | undefined {
  const s = ctx.sents.find((x) => pos >= x.span.start && pos < x.span.end);
  if (!s) return undefined;
  return clauses(ctx.text, s).find((c) => pos >= c.span.start && pos < c.span.end) ?? s;
}

function short(s: string, n = 70): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
}

// ── extractors ─────────────────────────────────────────────────────────────

const GOAL_NOUNS = String.raw`website|web ?site|site|web ?page|landing page|online store|online shop|app|application|mobile app|logo|poster|brochure|menu card|banner|flyer|branding|visiting cards?|business cards?|social media posts?|tool|dashboard|system|software|portal|platform`;
const BUSINESS = String.raw`bakery|shop|store|showroom|restaurant|cafe|café|clinic|salon|parlou?r|gym|school|classes|coaching(?: cent(?:er|re))?|(?:tiffin |training |service |yoga )cent(?:er|re)|resort|tuition(?: centre| center| classes)?|boutique|business|startup|company|firm|agency|hotel|studio|kitchen|dhaba|hospital|pharmacy|medical|ngo|academy|dukaan|dukan|garage|farm|dairy|photography`;
const GOAL_RES = [
  new RegExp(String.raw`\b(?:${GOAL_NOUNS})\s+for\s+(?:my|our|a|an|the|mera|hamara|meri)?\s*([a-z][\w&' -]{1,40}?)(?=\s*(?:[,.!?;:\n]|$|\band\b|\bwith\b|\bthat\b|\bwhich\b|\bso\b|\bwhere\b|\bto\b|\bin\b|\bjo\b|\bke\b))`, 'gi'),
  // "a portfolio website", "an ecommerce app" (adjectives such as "modern" are not a purpose).
  new RegExp(
    String.raw`\b(?:a|an|my|our)\s+((?!(?:existing|current|old|own|simple|basic|small|new|good|nice|modern|premium|cool|sleek|quick|proper|professional|beautiful|attractive|full|complete|mobile|web|online|single|one|landing|static|dynamic|custom|great|best)\b)[a-z][\w-]{2,20}(?:\s(?!(?:website|site|app)\b)[a-z][\w-]{2,20})?)\s+(?:website|web ?site|site|app|application)\b`,
    'gi',
  ),
  new RegExp(String.raw`\b(?:i|we)\s+(?:run|own|have|manage|started|opened)\s+(?:a|an)\s+(?:small\s+|new\s+)?([a-z][\w&' -]{1,30}?)(?=\s*(?:[,.!?;:\n]|$|\band\b|\bin\b|\bnear\b|\bcalled\b))`, 'gi'),
  new RegExp(String.raw`\b(?:my|our|mera|meri|hamara|hamari)\s+((?:\w+\s)?(?:bakery|shop|store|restaurant|cafe|café|clinic|salon|gym|school|coaching(?: centre| center| classes)?|boutique|business|startup|company|brand|firm|agency|hotel|studio|kitchen|dhaba|hospital|pharmacy|ngo|academy|cloud kitchen|dukaan|dukan))\b`, 'gi'),
  // "restaurant ke liye", "apni saree dukaan ke liye"
  new RegExp(String.raw`(?<![\w])(?:(?:apni|apne|apna|mere|meri|mera|hamare|hamari|ek)\s+)?((?:(?!(?:chahiye|website|app|site|apni|apne|mere|meri|hamare|ek|ki|ke|ka)\b)[a-z]+\s)?(?:${BUSINESS}))\s+(?:ke|k|kay)\s+(?:liye|lie)\b`, 'gi'),
  // "enga bakery ku", "maa restaurant kosam", "namma clinic ge", "amar boutique er jonno", "kadaiku"
  new RegExp(String.raw`(?<![\p{L}\p{M}])(?:(?:${MY_WORDS})\s+)?((?:(?!(?:${MY_WORDS}|${NEED_WORDS}|website|app|logo|site|oru|ek|ekta)(?![\p{L}\p{M}]))[\p{L}\p{M}]+\s+)?(?:${BUSINESS}|${SHOP_WORDS}))(?:['’]?\s*)(?:${FOR_WORDS})(?![\p{L}\p{M}])`, 'giu'),
  // "amar cake er dokaner website", "namma shop app"
  new RegExp(String.raw`(?<![\p{L}\p{M}])(?:${MY_WORDS})\s+((?:[\p{L}\p{M}]+\s+){0,2}(?:${BUSINESS}|${SHOP_WORDS}))(?:er|chi|chya)?\s+(?:website|app|logo)(?![\p{L}\p{M}])`, 'giu'),
  // "I am a photographer", "We are a small gym in Mysuru"
  new RegExp(String.raw`\b(?:i am|i['’]m|we are|we['’]re)\s+(?:a|an)\s+(?:small\s+|new\s+)?([a-z][\w&' -]{2,30}?)(?=\s*(?:[,.!?;:\n]|$|\band\b|\bin\b|\bfrom\b|\bat\b|\bbased\b|\bwho\b|\blooking\b))`, 'gi'),
];

function extractGoal(ctx: Ctx, slot: SlotTemplate) {
  for (const re of GOAL_RES) {
    for (const { match, span } of matchAll(ctx.text, re)) {
      const entity = match[1].trim().replace(/\s+/g, ' ');
      if (!entity || /^(it|this|that|me|us|you|them|free|now|team|group|bit|big|little|new|looking|existing|current|old)$/i.test(entity)) continue;
      if (isNegated(ctx.text, span)) continue;
      const noun = ctx.tpl.noun === 'project' ? '' : ` ${ctx.tpl.noun}`;
      const label = re === GOAL_RES[0] || re === GOAL_RES[1] ? `${capitalise(entity)}${noun}` : `For: ${entity}`;
      if (add(ctx, slot.id, label, span, { key: 'goal' })) return;
    }
  }
}

const PAGE_NAMES = String.raw`home|about(?: us)?|contact(?: us)?|menu|gallery|services|products|shop|blog|faq|team|careers|pricing|testimonials|portfolio|booking|order`;

function extractPages(ctx: Ctx, slot: SlotTemplate) {
  const unitRe = new RegExp(String.raw`^(?:${slot.unit ?? 'page'})`, 'i');
  for (const q of findCounts(ctx.text)) {
    if (!unitRe.test(q.unit ?? '')) continue;
    if (q.approx === 'around') {
      add(ctx, slot.id, `${slot.label}: about ${q.text}`, q.span, { status: 'unclear', readings: ['Exactly that', 'A little more is fine', 'Please suggest'] });
    } else {
      add(ctx, slot.id, `${slot.label}: ${q.text}`, q.span);
    }
  }
  for (const { span } of matchAll(ctx.text, /\b(?:one[- ]page(?:r)?|single[- ]page|landing page)\b/gi)) {
    add(ctx, slot.id, `${slot.label}: a single page`, span);
  }
  const named = new RegExp(String.raw`\b(?:${PAGE_NAMES})\b`, 'gi');
  for (const s of ctx.sents) {
    if (!/\bpages?\b|\bsections?\b|\btabs?\b/i.test(s.text)) continue;
    const names = [...new Set((s.text.match(named) ?? []).map((n) => capitalise(n.toLowerCase())))];
    if (names.length >= 2) add(ctx, slot.id, `Pages named: ${names.join(', ')}`, s.span);
  }
}

function extractLexicon(ctx: Ctx, slot: SlotTemplate, entries: FeatureEntry[], labelPrefix = '') {
  for (const e of entries) {
    if (e.types && !e.types.includes(ctx.tpl.type)) continue;
    const re = compile(e.pattern);
    for (const m of ctx.text.matchAll(re)) {
      const span = { start: m.index!, end: m.index! + m[0].length };
      if (ctx.exclude.some((x) => overlaps(x, span))) continue;
      // "We have a logo", "logo we have", "logo hai already": theirs to send, not work to do.
      if (e.key === 'd-logo' && (/\b(?:have|got) (?:a |an |the |our |my )?$/i.test(ctx.text.slice(Math.max(0, span.start - 16), span.start)) || /^\s*(?:(?:we|i) (?:already )?have|(?:hai )?already|pehle se hai)\b/i.test(ctx.text.slice(span.end, span.end + 20)))) continue;
      if (isNegated(ctx.text, span)) {
        if (!ctx.notWanted.some((n) => n.key === e.key)) {
          const c = clauseAt(ctx, span.start);
          ctx.notWanted.push({ label: `${labelPrefix}${e.label}`, key: e.key, quote: quoteOf(ctx.text, c ? c.span : span) });
        }
        continue;
      }
      const item = add(ctx, slot.id, `${labelPrefix}${e.label}`, span, { key: e.key });
      if (item) {
        ctx.featureKeys.add(e.key);
        if (e.impliesPayments) ctx.activated.add('payments');
        break;
      }
    }
  }
}

const PROVIDE_NOUNS = String.raw`photos?|pictures?|pics|images?|content|text|copy|logo|details|descriptions?|menu (?:list|items|details)|product (?:details|list|photos)|data|videos?|information|info`;
const PROVIDE_VERBS = String.raw`send|provide|give|share|have|ready|arrange|upload|bhej|bhejunga|bhejenge|de dunga|de denge|de dungi|mil jayega|will get you`;

function extractContent(ctx: Ctx, slot: SlotTemplate) {
  const nounRe = new RegExp(String.raw`\b(?:${PROVIDE_NOUNS})\b`, 'gi');
  const verbRe = new RegExp(String.raw`\b(?:${PROVIDE_VERBS})\b`, 'i');
  const youRe = /\byou (?:will |can |should |have to |need to )?(?:write|create|find|arrange|take|shoot|handle)\b/i;
  let photos = false;
  let words = false;
  for (const s of ctx.sents) {
    for (const c of clauses(ctx.text, s)) {
      const nouns = c.text.match(nounRe);
      if (!nouns || !verbRe.test(c.text + ' ' + s.text) && !youRe.test(c.text)) continue;
      if (!verbRe.test(c.text) && !youRe.test(c.text)) continue;
      const kinds = [...new Set(nouns.map((n) => n.toLowerCase()))];
      const byYou = youRe.test(c.text);
      const label = byYou ? `You provide: ${kinds.join(', ')}` : `Client sends: ${kinds.join(', ')}`;
      if (add(ctx, slot.id, label, c.span, { key: byYou ? 'content-you' : 'content-client' })) {
        if (kinds.some((k) => /photo|picture|pic|image|video/.test(k))) photos = true;
        if (kinds.some((k) => /content|text|copy|description|detail|info|data/.test(k))) words = true;
      }
    }
  }
  if (photos && !words && ctx.tpl.slots.some((s) => s.id === 'copy')) ctx.activated.add('copy');
}

const COLOURS = String.raw`red|blue|green|yellow|pink|purple|orange|black|white|gold(?:en)?|silver|brown|pastel|maroon|grey|gray|beige|navy|teal|cream|lavender|peach|mint`;

function extractDesign(ctx: Ctx, slot: SlotTemplate) {
  const refRe = /\b(?:like|similar to|inspired by|same (?:style )?as|reference:?)\s+((?:www\.)?[a-z0-9][\w.-]*\.(?:com|in|co|io|org|net|store|shop)|[A-Z][\w&'-]+(?:\s[A-Z][\w&'-]+){0,2}(?:'s)?(?:\s+(?:website|site|app|design|logo|page|style))?)/g;
  for (const { match, span } of matchAll(ctx.text, refRe)) {
    if (/^(?:amazon|flipkart|zomato|swiggy|uber|ola|instagram|facebook|whatsapp|airbnb|netflix|myntra|meesho|zepto|blinkit|paytm|phonepe|youtube|linkedin)\b/i.test(match[1])) continue;
    add(ctx, slot.id, `Reference: like ${match[1]}`, span, { key: 'design-ref' });
  }
  const colRe = new RegExp(String.raw`\b(?:${COLOURS})(?:\s*(?:and|&|,|\/)\s*(?:${COLOURS}))*\s*(?:colou?rs?|theme|shades?|tones?|combination|palette)\b`, 'gi');
  for (const { match, span } of matchAll(ctx.text, colRe)) add(ctx, slot.id, `Colours: ${match[0]}`, span, { key: 'design-colour' });
  for (const { span } of matchAll(ctx.text, /\b(?:we|i) (?:already )?have (?:a |our |my )?logo\b|\bexisting logo\b/gi)) {
    add(ctx, slot.id, 'Existing logo to use', span, { key: 'design-logo' });
  }
}

const TIME_CUE = /(?:within|in|by|before|deadline|ready|live|launch|launched|complete|completed|finish|finished|deliver|delivered|done|tak|mein|need it|needed|start(?:ing)?|opening|due)\W+(?:\w+\W+){0,3}$/i;

function extractDeadline(ctx: Ctx, slot: SlotTemplate) {
  for (const q of findDates(ctx.text)) {
    add(ctx, slot.id, `Deadline: ${q.text}`, q.span);
  }
  for (const q of findDurations(ctx.text)) {
    const before = ctx.text.slice(Math.max(0, q.span.start - 40), q.span.start);
    const after = ctx.text.slice(q.span.end, q.span.end + 12);
    if (/\b(?:support|maintenance|warranty|bug fix(?:es)?)\b/i.test(before + after)) continue;
    const indic = new RegExp(INDIC_DURATION_RE.source, 'iu').test(q.text) && new RegExp(String.raw`^[^.!?\n।]{0,24}?(?:${NEED_WORDS})|^\s*(?:$|[.!?\n।])`, 'iu').test(ctx.text.slice(q.span.end, q.span.end + 50));
    // An ending already says "within": "maasathula", "tingalalli", "mahinyat".
    const within = /(?:kulla|ula|la|lo|lu|alli|ullil|yat|moddhe|modhye|ma|vich|துல|ల్లో|ದಲ್ಲಿ|ত|মধ্যে)$/iu.test(q.text) && new RegExp(INDIC_DURATION_RE.source, 'iu').test(q.text);
    if (!indic && !within && !TIME_CUE.test(before) && !/^\s*(?:tak|mein|me|ke andar)\b/i.test(after)) {
      // "2 months." on its own is probably the deadline, but the client did not say so: ask.
      if (isWhole(ctx, q.span)) add(ctx, slot.id, `Deadline? "${q.text}"`, q.span, { status: 'unclear', readings: [`Ready within ${q.text}`, 'Something else'] });
      continue;
    }
    if (q.approx === 'around') {
      add(ctx, slot.id, `Deadline: about ${q.text}`, widen(ctx.text, q.span), { status: 'unclear', readings: ['Exactly that', 'A little later is fine', 'It is a hard deadline'] });
    } else {
      add(ctx, slot.id, `Deadline: ${q.approx === 'upper' ? 'within ' : ''}${q.text}`, widen(ctx.text, q.span));
    }
  }
}

/** Is this span a sentence or clause of its own ("2 months.", "15k only")? */
function isWhole(ctx: Ctx, span: Span): boolean {
  const rest = (c: Segment) => (ctx.text.slice(c.span.start, span.start) + ctx.text.slice(span.end, c.span.end)).replace(/\b(?:only|max(?:imum)?|rs|please|pls|time|hai|around|about|approx(?:imately)?|roughly|lagbhag|under|up ?to|within|tak|ok|okay)\b|[^\p{L}\p{M}\p{N}]/giu, '').replace(new RegExp(`^(?:${UPTO_AFTER})+$`, 'iu'), '');
  return ctx.sents.some((s) => [s, ...clauses(ctx.text, s)].some((c) => c.span.start <= span.start && c.span.end >= span.end && rest(c) === ''));
}

const HEDGE_BEFORE = /(?:around|approx\.?|approximately|about|roughly|nearly|close to|~|lagbhag|takriban|almost|under|below|less than|within|upto|up to|max(?:imum)?|not more than|at most|no more than|at least|minimum|min\.?|more than|above|over)\s*$/i;

/** Extend a span left to include a hedge word ("around ₹25k"), so the receipt shows it. */
function widen(text: string, span: Span): Span {
  const before = text.slice(Math.max(0, span.start - 24), span.start);
  const m = before.match(HEDGE_BEFORE);
  return m ? { start: span.start - m[0].length, end: span.end } : span;
}

function extractBudget(ctx: Ctx, slot: SlotTemplate) {
  for (const q of findBudgets(ctx.text)) {
    const span = widen(ctx.text, q.span);
    if (q.max !== undefined) {
      // "20k to 30k" is one budget with two ends, not two budgets.
      add(ctx, slot.id, `Budget: ${q.text}`, span, { status: 'unclear', readings: ['The higher figure is my limit', 'Closer to the lower figure', 'Depends on what is included'] });
      continue;
    }
    if (q.bare) {
      if (!isWhole(ctx, q.span) || ctx.items.some((i) => i.slot === slot.id)) continue;
      if (q.approx === 'upper') add(ctx, slot.id, `Budget: up to ${q.text}`, span);
      else add(ctx, slot.id, `Budget? "${q.text}"`, span, { status: 'unclear', readings: [`${q.text} is my full budget`, 'Something else'] });
      continue;
    }
    if (q.approx === 'around') {
      add(ctx, slot.id, `Budget: around ${q.text}`, span, {
        status: 'unclear',
        readings: [`Fixed at ${q.text}`, `${q.text} is the most I can pay`, 'Flexible for the right features'],
      });
    } else if (q.approx === 'upper') {
      add(ctx, slot.id, `Budget: up to ${q.text}`, span);
    } else if (q.approx === 'lower') {
      add(ctx, slot.id, `Budget: at least ${q.text}`, span);
    } else {
      add(ctx, slot.id, `Budget: ${q.text}`, span);
    }
  }
}

function extractQuantity(ctx: Ctx, slot: SlotTemplate) {
  extractPages(ctx, slot);
}

function extractCues(ctx: Ctx, slot: SlotTemplate) {
  if (!slot.cues) return;
  const re = new RegExp(slot.cues.source, slot.cues.flags.includes('g') ? slot.cues.flags : slot.cues.flags + 'g');
  for (const { span } of matchAll(ctx.text, re)) {
    if (ctx.exclude.some((x) => overlaps(x, span))) continue;
    if (isNegated(ctx.text, span)) continue;
    // Where a design is used is the word itself ("instagram"), not the whole sentence around it.
    if (slot.id === 'usage') {
      if (add(ctx, slot.id, `${slot.label}: ${capitalise(ctx.text.slice(span.start, span.end))}`, span)) return;
      continue;
    }
    const c = clauseAt(ctx, span.start);
    if (!c) continue;
    if (add(ctx, slot.id, `${slot.label}: ${short(c.text)}`, c.span)) return;
  }
}

// ── cross-slot rules ───────────────────────────────────────────────────────

function hasSlot(tpl: ProjectTemplate, id: string) {
  return tpl.slots.some((s) => s.id === id);
}

/** Map a lexicon slot hint onto a slot this project type actually has. */
export function resolveSlot(tpl: ProjectTemplate, hint: string): string {
  if (hasSlot(tpl, hint)) return hint;
  const fallbacks: Record<string, string[]> = {
    pages: ['quantity', 'items', 'features', 'deliverables'],
    features: ['items', 'deliverables'],
    payments: ['paymentTerms'],
    platforms: ['features', 'deliverables'],
    maintenance: ['updates', 'revisions'],
    design: ['design'],
  };
  for (const f of fallbacks[hint] ?? []) if (hasSlot(tpl, f)) return f;
  const firstDeliverable = tpl.slots.find((s) => s.kind === 'deliverable' && !s.hidden);
  return firstDeliverable?.id ?? tpl.slots[0].id;
}

function addVagueItems(ctx: Ctx, vague: VagueHit[]) {
  for (const v of vague) {
    if (ctx.exclude.some((x) => overlaps(x, v.span))) continue;
    if (v.category === 'loophole') {
      // "Maybe a blog if possible": ask about the whole clause, once.
      const c = clauseAt(ctx, v.span.start);
      if (c && c.text.split(/\s+/).length <= 14) {
        const slotId = resolveSlot(ctx.tpl, 'features');
        v.slot = slotId;
        if (ctx.items.some((i) => i.note === 'loophole' && i.quote && overlaps(i.quote.span, c.span))) continue;
        // A feature named inside a loophole clause was not asked for firmly: it is not confirmed.
        ctx.items = ctx.items.filter((i) => !(i.status === 'confirmed' && i.slot === slotId && i.quote && i.quote.span.start >= c.span.start && i.quote.span.end <= c.span.end));
        ctx.items.push({ id: uid('it'), slot: slotId, label: `Optional? "${short(c.text, 60)}"`, status: 'unclear', source: 'rules', quote: quoteOf(ctx.text, c.span), readings: v.readings, note: 'loophole' });
        continue;
      }
    }
    const slotId = resolveSlot(ctx.tpl, v.slot ?? 'features');
    const slot = ctx.tpl.slots.find((s) => s.id === slotId)!;
    v.slot = slotId;
    // Item quotes the vague word itself; the label names the decision it blurs.
    const item: BriefItem = {
      id: uid('it'),
      slot: slotId,
      label: `${slot.label}: "${v.term}"`,
      status: 'unclear',
      source: 'rules',
      quote: quoteOf(ctx.text, v.span),
      readings: v.readings,
      note: `vague-${v.category}`,
    };
    ctx.items.push(item);
  }
}

function addRiskItems(ctx: Ctx, risks: RiskHit[]) {
  for (const r of risks) {
    const slotId = resolveSlot(ctx.tpl, r.slot);
    // "Unlimited revisions please" is a risk to settle, never at the same time an agreed term.
    const cued = (i: BriefItem) => i.status === 'confirmed' && !i.key && i.quote && overlaps(i.quote.span, r.span) && ctx.tpl.slots.some((s) => s.id === i.slot && s.extractor === 'cues');
    ctx.items = ctx.items.filter((i) => !cued(i));
    if (ctx.items.some((i) => i.quote && overlaps(i.quote.span, r.span) && i.status === 'unclear')) continue;
    ctx.items.push({
      id: uid('it'),
      slot: slotId,
      label: `Risk: "${r.term}"`,
      status: 'unclear',
      source: 'rules',
      quote: quoteOf(ctx.text, r.span),
      readings: [r.safer, 'Keep it as the client wrote it'],
      note: `risk:${r.risk}`,
    });
  }
}

const CHOICE_RE = new RegExp(String.raw`(?<![\p{L}])(${CHOICE_TERMS})\s*(?:or|\/|ya|ki)\s*(${CHOICE_TERMS})(?![\p{L}])`, 'giu');

function addChoiceItems(ctx: Ctx) {
  for (const m of ctx.text.matchAll(CHOICE_RE)) {
    const [whole, a, b] = m;
    if (a.toLowerCase() === b.toLowerCase()) continue;
    const span = { start: m.index!, end: m.index! + whole.length };
    if (ctx.exclude.some((x) => overlaps(x, span))) continue;
    const hint = /android|ios|iphone|web|app|website/i.test(a + b)
      ? 'platforms'
      : /upi|card|cash|cod|razorpay|paytm|stripe/i.test(a + b)
        ? 'payments'
        : /blue|red|green|black|white|gold|light|dark/i.test(a + b)
          ? 'design'
          : 'features';
    const slotId = resolveSlot(ctx.tpl, hint);
    ctx.items.push({
      id: uid('it'),
      slot: slotId,
      label: `Not decided: ${a} or ${b}`,
      status: 'unclear',
      source: 'rules',
      quote: quoteOf(ctx.text, span),
      readings: [capitalise(a), capitalise(b), 'Both'],
      note: 'choice',
    });
  }
}

const NEED_RE = /\b(?:should(?: be able to)?|must|need(?:s)?(?: to)?|want(?:s)?(?: to)?|would like(?: to)?|require(?:s)?|has to|have to|looking for)\s+(.{3,90})$/i;
/** "members class book pannanum", "customers order cheyyali" */
const INDIC_NEED_RE = new RegExp(String.raw`^(.{3,70}?)\s+(?:${NEED_WORDS})\s*$`, 'iu');
const INDIC_DO_RE = /^(.{3,80}?\s[\p{L}\p{M}]{2,}(?:anum|aanum|yali|aali|beku|anam|\sparbe|ணும்|వాలి|ಬೇಕು))$/iu;
const HINGLISH_NEED_RE = /^(.{3,70}?)\s+(?:chahiye|hona chahiye|hona hai|karna hai|banana hai|chahte hain|chahta hoon|chahti hoon)\b/i;
const STOP = /^(?:it|this|that|a|an|the|to|be|have|get|make|do|something|anything|help|you|me|us|one|some|more|it to|to be)$/i;

function addNeedClauses(ctx: Ctx) {
  const slotId = resolveSlot(ctx.tpl, 'features');
  for (const s of ctx.sents) {
    for (const c of clauses(ctx.text, s)) {
      if (ctx.exclude.some((x) => overlaps(x, c.span))) continue;
      if (ctx.items.some((i) => i.quote && overlaps(i.quote.span, c.span))) continue;
      if (ctx.notWanted.some((n) => overlaps(n.quote.span, c.span)) || /\b(?:not?|don['’]?t|nahi|nahin|without)\b/i.test(c.text)) continue;
      if (new RegExp(String.raw`(?<![\p{L}\p{M}])(?:${NOT_WORDS})(?![\p{L}\p{M}])`, 'iu').test(c.text)) continue;
      const m = c.text.match(NEED_RE) ?? c.text.match(HINGLISH_NEED_RE) ?? c.text.match(INDIC_NEED_RE) ?? c.text.match(INDIC_DO_RE);
      if (!m) continue;
      const rest = m[1].replace(/[.!?]+$/, '').trim();
      const words = rest.split(/\s+/);
      if (words.length < 2 || words.length > 14 || STOP.test(rest)) continue;
      // "Maaku oka manchi website kavali" asks for a website, not for a feature.
      if (/\b(?:website|site|app|logo|design|quote|price|help)$/i.test(rest) && (words.length <= 3 || detectIndic(ctx.text))) continue;
      if (/(?:வெப்சைட்|వెబ్‌?సైట్|ವೆಬ್‌?ಸೈಟ್|वेबसाइट|ওয়েবসাইট)$/u.test(rest)) continue;
      add(ctx, slotId, capitalise(short(rest)), c.span, { key: 'need-clause' });
    }
  }
}

const EXTRACTORS: Record<SlotTemplate['extractor'], (ctx: Ctx, slot: SlotTemplate) => void> = {
  goal: extractGoal,
  pages: extractPages,
  features: (ctx, slot) => extractLexicon(ctx, slot, FEATURES),
  payments: (ctx, slot) => {
    const before = ctx.featureKeys.size;
    extractLexicon(ctx, slot, PAYMENT_METHODS, 'Payment: ');
    if (ctx.featureKeys.size > before) ctx.activated.add(slot.id);
  },
  platforms: (ctx, slot) => extractLexicon(ctx, slot, PLATFORMS, 'Platform: '),
  designItems: (ctx, slot) => extractLexicon(ctx, slot, DESIGN_ITEMS),
  content: extractContent,
  design: extractDesign,
  deadline: extractDeadline,
  budget: extractBudget,
  quantity: extractQuantity,
  cues: extractCues,
};

export function findInjection(text: string): { text: string; span: Span } | undefined {
  const m = text.match(INJECTION);
  if (!m || m.index === undefined) return undefined;
  const s = sentences(text).find((x) => m.index! >= x.span.start && m.index! < x.span.end);
  const span = s?.span ?? { start: m.index, end: m.index + m[0].length };
  return { text: text.slice(span.start, span.end), span };
}

export function extractItems(
  text: string,
  tpl: ProjectTemplate,
  vague: VagueHit[],
  risks: RiskHit[],
  privacy: PrivacyHit[],
): ExtractResult {
  const injection = findInjection(text);
  const ctx: Ctx = {
    text,
    tpl,
    sents: sentences(text),
    exclude: [...privacy.map((p) => p.span), ...(injection ? [injection.span] : [])],
    items: [],
    activated: new Set(),
    featureKeys: new Set(),
    notWanted: [],
  };
  // Features first so payments know whether they apply.
  const order = [...tpl.slots].sort((a, b) => (a.extractor === 'features' ? -1 : b.extractor === 'features' ? 1 : 0));
  for (const slot of order) EXTRACTORS[slot.extractor](ctx, slot);
  // Payment methods mentioned in a template whose payments slot is not a lexicon slot.
  addChoiceItems(ctx);
  addVagueItems(ctx, vague);
  addRiskItems(ctx, risks);
  addNeedClauses(ctx);
  ctx.items.sort((a, b) => (a.quote?.span.start ?? 0) - (b.quote?.span.start ?? 0));
  return { items: ctx.items, activated: [...ctx.activated], featureKeys: [...ctx.featureKeys], notWanted: ctx.notWanted.filter((n) => !ctx.featureKeys.has(n.key)), injection };
}
