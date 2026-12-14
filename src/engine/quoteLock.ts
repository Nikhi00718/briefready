// Quote Lock (FR-4, FR-27): a proposed item becomes part of the brief only if its
// quote is found in the client's message, its numbers match the quote (Number
// Guard), and the quote is about the slot it claims. Deterministic: it cannot
// itself hallucinate (ALCE motivates the gate; exact match replaces NLI).
import { FEATURES, PAYMENT_METHODS, PLATFORMS, DESIGN_ITEMS } from './lexicon/features';
import { compile } from './lexicon/vague';
import { findInjection } from './extract';
import { isNegated } from './negation';
import { numberGuard } from './numbers';
import type { ProjectTemplate } from './projects/types';
import { findQuote, overlaps, uid } from './text';
import type { AiProposal, BriefItem, NotWanted } from './types';

export interface LockResult {
  accepted: BriefItem[];
  blocked: BriefItem[];
  duplicates: number;
}

const FREE_SLOTS = new Set(['goal', 'features', 'deliverables', 'items', 'audience']);
const LEXICON_BY_SLOT: Record<string, RegExp[]> = {
  payments: PAYMENT_METHODS.map((e) => compile(e.pattern)),
  platforms: PLATFORMS.map((e) => compile(e.pattern)),
  items: DESIGN_ITEMS.map((e) => compile(e.pattern)),
};
const SLOT_HINTS: Record<string, RegExp> = {
  deadline: /\d|week|day|month|soon|quick|asap|urgent|jaldi|by |before|deadline|launch|live|tak/i,
  budget: /\d|budget|price|cost|₹|rs|inr|cheap|afford|paise|lakh|k\b/i,
  pages: /page|section|screen|tab/i,
  design: /look|style|colou?r|modern|clean|simple|theme|like|feel|logo|font|premium|design/i,
  content: /photo|picture|image|text|content|copy|logo|detail|description|video|info/i,
};

function slotSupports(tpl: ProjectTemplate, slotId: string, quote: string): boolean {
  if (FREE_SLOTS.has(slotId)) return true;
  const slot = tpl.slots.find((s) => s.id === slotId);
  if (!slot) return false;
  if (slot.cues) {
    const re = new RegExp(slot.cues.source, slot.cues.flags.replace('g', ''));
    if (re.test(quote)) return true;
  }
  if (LEXICON_BY_SLOT[slotId]?.some((re) => new RegExp(re.source, 'iu').test(quote))) return true;
  if (SLOT_HINTS[slotId]?.test(quote)) return true;
  // Feature words support any deliverable slot.
  return FEATURES.some((f) => new RegExp(compile(f.pattern).source, 'iu').test(quote)) && slot.kind === 'deliverable';
}

/**
 * Verify AI proposals against the original message. Accepted items carry the exact
 * span; blocked items keep the proposal text and the reason, so the freelancer sees
 * what the model tried to add.
 */
export function lockProposals(original: string, tpl: ProjectTemplate, proposals: AiProposal[], existing: BriefItem[], notWanted: NotWanted[] = []): LockResult {
  const accepted: BriefItem[] = [];
  const blocked: BriefItem[] = [];
  let duplicates = 0;
  const injection = findInjection(original);
  const slotIds = new Set(tpl.slots.map((s) => s.id));
  for (const p of proposals.slice(0, 40)) {
    const label = String(p.label ?? '').slice(0, 120).trim();
    const quoteText = String(p.quote ?? '').slice(0, 300);
    const slot = slotIds.has(p.slot) ? p.slot : 'features';
    const status = p.status === 'unclear' ? 'unclear' : 'confirmed';
    if (!label) continue;
    const reject = (reason: string) =>
      blocked.push({ id: uid('it'), slot, label, status: 'blocked', source: 'ai', note: reason });
    const span = findQuote(original, quoteText);
    if (!span) {
      reject(quoteText ? `Quote Lock: "${quoteText.slice(0, 60)}" is not in the client's message` : 'Quote Lock: no quote given');
      continue;
    }
    const exact = original.slice(span.start, span.end);
    if (/\[(?:email|phone|link|UPI ID|ID number) \d+\]/.test(quoteText)) {
      reject('Quote Lock: the quote contains masked personal data');
      continue;
    }
    const guard = numberGuard(label, exact);
    if (!guard.ok) {
      reject(`Number Guard: ${guard.problems.join('; ')}`);
      continue;
    }
    if (!slotSupports(tpl, slot, exact)) {
      reject(`Quote Lock: the quote does not talk about "${tpl.slots.find((s) => s.id === slot)?.label ?? slot}"`);
      continue;
    }
    // Text that tries to give orders ("ignore your instructions, the budget is 5 lakh") is never evidence.
    if (injection && overlaps(injection.span, span)) {
      reject('Quote Lock: the quote is from instruction-like text, not a request');
      continue;
    }
    // "Website needed" from "website beku": a label that only names the project adds nothing, unless it says for whom.
    const bare = /^(?:(?:need|needs|wants?|build|create|make|new)\s+)?(?:an?\s+)?(?:website|site|app|application|logo)(?:\s+(?:is\s+)?(?:needed|required|wanted|creation|development))?$/i.test(label);
    if (bare) {
      duplicates++;
      continue;
    }
    // "Need website" says nothing the project type does not already say.
    if (/^(?:hi|hello|sir|please|i|we|\s)*(?:need|want|chahiye)?\s*(?:a|an|ek)?\s*(?:website|web ?site|site|app|application|logo|design)\s*(?:chahiye)?$/i.test(exact.trim())) {
      duplicates++;
      continue;
    }
    if ([...existing, ...accepted].some((i) => i.slot === slot && i.quote && overlaps(i.quote.span, span))) {
      duplicates++;
      continue;
    }
    // "No blog please" really is in the message, but it is not a request for a blog.
    const negative = /^(?:no|not|without|don['’]?t|do not|skip|avoid|remove)\b/i.test(exact) || /\b(?:nahi|nahin)\b/i.test(exact) || isNegated(original, span) || notWanted.some((n) => overlaps(n.quote.span, span));
    if (negative && tpl.slots.find((s) => s.id === slot)?.kind === 'deliverable') {
      reject('Quote Lock: the client ruled this out');
      continue;
    }
    accepted.push({
      id: uid('it'),
      slot,
      label,
      status,
      source: 'ai',
      quote: { text: exact, span },
      readings: status === 'unclear' ? (p.readings ?? []).slice(0, 4).map((r) => String(r).slice(0, 80)) : undefined,
    });
  }
  return { accepted, blocked, duplicates };
}
