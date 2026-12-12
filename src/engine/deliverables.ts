// Deliverables checklist (FR-23) and Scope Fence (FR-24). One action per line,
// each with a receipt, so every line can be ticked off and traced (Paska:
// non-atomic requirements are split).
import type { ProjectTemplate } from './projects/types';
import { capitalise, uid } from './text';
import type { Brief, BriefItem, Deliverable, SlotState } from './types';

function receiptOf(item: BriefItem, questionText?: string): string {
  if (item.changeOrder) return `change order ${item.changeOrder.n}: "${item.changeOrder.quote.replace(/\s+/g, ' ').trim()}"`;
  if (item.quote) return `"${item.quote.text.replace(/\s+/g, ' ').trim()}"`;
  if (item.answerRef) return `client's answer, round ${item.answerRef.round}${questionText ? ` (${questionText})` : ''}`;
  if (item.source === 'you') return 'added by you';
  return '';
}

/** "I'll send both": the client's own part, agreed with them but not something the freelancer delivers. */
export function isClientTask(item: BriefItem): boolean {
  if (item.key === 'content-client') return true;
  return (item.slot === 'content' || item.slot === 'copy') && /\bI(?:['’]ll| will) send\b/i.test(item.label) && !/\b(?:you|together)\b/i.test(item.label);
}

/** How a line reads in the checklist and the agreement: "10 instagram posts", not the question it answers. */
function clean(item: BriefItem): string {
  const label = item.label.trim();
  return item.slot === 'quantity' && item.quote && label.includes(': ') ? capitalise(label.slice(label.indexOf(': ') + 2)) : label;
}

export function buildDeliverables(tpl: ProjectTemplate, brief: Brief, slots: SlotState[]): Deliverable[] {
  const deliverableSlots = new Set(tpl.slots.filter((s) => s.kind === 'deliverable').map((s) => s.id));
  const applicable = new Set(slots.map((s) => s.id));
  const manual = brief.deliverables.filter((d) => !d.auto);
  const takenItems = new Set(manual.map((d) => d.fromItemId).filter(Boolean));
  const previous = new Map(brief.deliverables.filter((d) => d.auto).map((d) => [d.fromItemId ?? d.text, d]));
  const out: Deliverable[] = [];
  const seen = new Set<string>();

  for (const item of brief.items) {
    if (!deliverableSlots.has(item.slot) || !applicable.has(item.slot)) continue;
    if (item.status !== 'confirmed' && item.status !== 'assumption') continue;
    if (isClientTask(item) || takenItems.has(item.id)) continue;
    // An unclear item in the same slot answered later: use the answer, not the vague words.
    const q = item.answerRef ? brief.questions.find((x) => x.id === item.answerRef!.questionId) : undefined;
    const text = clean(item);
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const prev = previous.get(item.id);
    out.push({
      id: prev?.id ?? uid('d'),
      text: item.status === 'assumption' ? `${text} (assumption — confirm with client)` : text,
      done: prev?.done ?? false,
      receipt: receiptOf(item, q?.text),
      fromItemId: item.id,
      auto: true,
    });
  }
  for (const imp of brief.impliedDeliverables) {
    const key = imp.text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const prev = previous.get(imp.text);
    out.push({ id: prev?.id ?? uid('d'), text: imp.text, done: prev?.done ?? false, receipt: imp.receipt, fromItemId: undefined, auto: true });
  }
  return [...out, ...manual];
}

export function buildScopeFence(tpl: ProjectTemplate, brief: Brief, deliverables: Deliverable[]): string[] {
  const keys = new Set(brief.featureKeys);
  for (const i of brief.items) if (i.key) keys.add(i.key);
  // First what the client ruled out, in their words, then the usual limits for this kind of project.
  const ruledOut = (brief.notWanted ?? []).filter((n) => !keys.has(n.key)).map((n) => `${n.label} (left out, as you asked: “${n.quote.text.slice(0, 80)}”)`);
  const usual = tpl.scopeFence
    .filter((f) => !(f.unlessKeys ?? []).some((k) => keys.has(k)))
    .filter((f) => !f.unlessDeliverable || !deliverables.some((d) => f.unlessDeliverable!.test(d.text)))
    .map((f) => f.text);
  return [...ruledOut, ...usual];
}
