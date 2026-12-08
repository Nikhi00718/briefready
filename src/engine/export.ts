// Exports (FR-25, FR-30, FR-31): Markdown brief, plain text, WhatsApp text,
// client-facing "what I understood" summary, questions as a chat message, and a
// Build Handoff for builders or AI coding tools.
import { maskText } from './privacy';
import { localDay } from './text';
import { template } from './projects';
import type { Brief, BriefItem, Question } from './types';

export interface ExportOptions {
  mask?: boolean;
  now?: Date;
}

const live = (b: Brief) => b.items.filter((i) => i.status !== 'blocked');
const visibleDeliverables = (b: Brief) => b.deliverables.filter((d) => d.text.trim());

function q(text: string, mask: boolean): string {
  return mask ? maskText(text) : text;
}

function receipt(item: BriefItem, mask: boolean): string {
  if (item.changeOrder) return `change order ${item.changeOrder.n}: "${q(item.changeOrder.quote, mask)}"`;
  if (item.quote) return `"${q(item.quote.text.replace(/\s+/g, ' ').trim(), mask)}"`;
  if (item.answerRef) return `client's answer (round ${item.answerRef.round})`;
  if (item.source === 'you') return 'added by you';
  return '';
}

function slotLabel(b: Brief, id: string): string {
  return b.slots.find((s) => s.id === id)?.label ?? template(b.projectType).slots.find((s) => s.id === id)?.label ?? id;
}

export function currentRound(b: Brief): Question[] {
  const approved = b.questions.filter((x) => x.status === 'approved');
  if (approved.length) return approved;
  return b.questions.filter((x) => x.status === 'sent' && x.round === b.agent.round);
}

export function toMarkdown(b: Brief, opts: ExportOptions = {}): string {
  if (b.documentOverride !== null && b.documentOverride !== undefined) return b.documentOverride;
  const mask = opts.mask ?? true;
  const tpl = template(b.projectType);
  const L: string[] = [];
  const items = live(b);
  const confirmed = items.filter((i) => i.status === 'confirmed');
  const unclear = items.filter((i) => i.status === 'unclear' && !i.note?.startsWith('clarified'));
  const missing = b.slots.filter((s) => s.status === 'missing');
  const assumptions = items.filter((i) => i.status === 'assumption');
  const date = (opts.now ?? new Date(b.updatedAt)).toLocaleDateString('en-CA');

  L.push(`# ${b.title} — draft brief`);
  L.push('');
  L.push(
    `**Project type:** ${tpl.label} · **Readiness:** ${b.readiness.settled}/${b.readiness.total} decisions settled (${b.readiness.label}) · **Version:** ${b.version} · **Date:** ${date}`,
  );
  if (b.clientName || b.freelancerName) L.push(`**Client:** ${b.clientName || '—'} · **Prepared by:** ${b.freelancerName || '—'}`);
  L.push('');
  L.push('## Original request');
  L.push('');
  for (const line of q(b.original, mask).split('\n')) L.push(`> ${line}`);
  L.push('');
  L.push(`## Confirmed requirements (${confirmed.length})`);
  L.push('');
  if (!confirmed.length) L.push('_None yet._');
  for (const i of confirmed) L.push(`- **${i.label}** — ${receipt(i, mask)}`);
  L.push('');
  L.push(`## Unclear wording (${unclear.length})`);
  L.push('');
  if (!unclear.length) L.push('_Nothing unclear._');
  for (const i of unclear) {
    const could = i.readings?.length ? ` Could mean: ${i.readings.join(' / ')}.` : '';
    const risk = i.note?.startsWith('risk:') ? ` Risk: ${i.note.slice(5)}` : '';
    L.push(`- **${slotLabel(b, i.slot)}** — ${receipt(i, mask)}.${could}${risk}`);
  }
  L.push('');
  L.push(`## Missing decisions (${missing.length})`);
  L.push('');
  if (!missing.length) L.push('_No missing decisions._');
  for (const s of missing) L.push(`- ${s.label}`);
  L.push('');
  if (assumptions.length) {
    L.push(`## Assumptions (yours, not yet confirmed by the client)`);
    L.push('');
    for (const i of assumptions) L.push(`- ${i.label}`);
    L.push('');
  }
  L.push('## Deliverables checklist');
  L.push('');
  const ds = visibleDeliverables(b);
  if (!ds.length) L.push('_No deliverables confirmed yet._');
  for (const d of ds) L.push(`- [${d.done ? 'x' : ' '}] ${d.text}${d.receipt ? `  ← ${q(d.receipt, mask)}` : ''}`);
  L.push('');
  const round = currentRound(b);
  L.push(`## Questions for the client${round.length ? ` (round ${round[0].round ?? b.agent.round + 1})` : ''}`);
  L.push('');
  if (!round.length) L.push('_No open questions._');
  round.forEach((x, n) => L.push(`${n + 1}. ${x.text}${x.options.length ? ` — ${[...x.options, 'Other'].join(' / ')}` : ''}`));
  L.push('');
  L.push('## Not included unless agreed');
  L.push('');
  for (const s of b.scopeFence) L.push(`- ${s}`);
  L.push('');
  if (b.decisions.length) {
    L.push('## Decision log');
    L.push('');
    for (const d of b.decisions) L.push(`- Round ${d.round} · ${slotLabel(b, d.slot)}: **${d.answer}** (${d.by === 'client' ? 'client' : 'recorded by you'}, ${localDay(d.at)})`);
    L.push('');
  }
  if (b.notes.trim()) {
    L.push('## Notes');
    L.push('');
    L.push(b.notes.trim());
    L.push('');
  }
  L.push('---');
  L.push('Prepared with BriefReady. Every confirmed requirement quotes the client\'s own words or answers.');
  return L.join('\n');
}

/** Plain text: Markdown with the markup removed. */
export function toPlainText(b: Brief, opts: ExportOptions = {}): string {
  return toMarkdown(b, opts)
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/_(.+?)_/g, '$1')
    .replace(/^> /gm, '  ')
    .replace(/^- \[( |x)\] /gm, (_m, x) => (x === 'x' ? '[done] ' : '[ ] '))
    .replace(/^- /gm, '• ');
}

/** WhatsApp formatting: *bold*, short sections. */
export function toWhatsApp(b: Brief, opts: ExportOptions = {}): string {
  return toMarkdown(b, opts)
    .replace(/^#\s+(.+)$/gm, '*$1*')
    .replace(/^#{2,6}\s+(.+)$/gm, '\n*$1*')
    .replace(/\*\*(.+?)\*\*/g, '*$1*')
    .replace(/^- \[( |x)\] /gm, (_m, x) => (x === 'x' ? '✅ ' : '☐ '))
    .replace(/^- /gm, '• ')
    .replace(/\n{3,}/g, '\n\n');
}

/** The round's questions as a chat message, for clients who prefer to reply in text. */
export function questionsMessage(b: Brief, questions: Question[], link?: string): string {
  const tpl = template(b.projectType);
  const L = [tpl.greeting, ''];
  questions.forEach((x, n) => {
    L.push(`${n + 1}. ${x.text}`);
    if (x.options.length) L.push(`   ${[...x.options, 'Other'].map((o, k) => `${String.fromCharCode(97 + k)}) ${o}`).join('  ')}`);
  });
  if (link) {
    L.push('');
    L.push(`Tap to answer: ${link}`);
  }
  return L.join('\n');
}

/** FR-30: "Here is what I understood" — a client-facing confirmation message. */
export function understoodMessage(b: Brief, opts: ExportOptions = {}): string {
  const mask = opts.mask ?? true;
  const tpl = template(b.projectType);
  const confirmed = live(b).filter((i) => i.status === 'confirmed' && i.slot !== 'goal');
  const L: string[] = [`Hi${b.clientName ? ' ' + b.clientName : ''}! Here is what I understood for your ${tpl.noun}${b.title ? ` (${b.title})` : ''}:`, ''];
  for (const i of confirmed.slice(0, 15)) L.push(`• ${q(i.label, mask)}`);
  const open = b.slots.filter((s) => s.status !== 'settled');
  if (open.length) {
    L.push('');
    L.push(`Still to decide: ${open.map((s) => s.label.toLowerCase()).join(', ')}.`);
  }
  L.push('');
  L.push('Not included unless we agree: ' + b.scopeFence.slice(0, 4).join('; ') + '.');
  L.push('');
  L.push('Please reply "OK" if this is right, or tell me what to change.');
  return L.join('\n');
}

/** FR-31: Build Handoff — what a builder (or an AI coding tool) needs, with receipts. */
export function buildHandoff(b: Brief, opts: ExportOptions = {}): string {
  const mask = opts.mask ?? true;
  const tpl = template(b.projectType);
  const items = live(b).filter((i) => i.status === 'confirmed');
  const L: string[] = [];
  L.push(`# Build handoff: ${b.title}`);
  L.push('');
  L.push(`Type: ${tpl.label}. Status: ${b.readiness.label} (${b.readiness.settled}/${b.readiness.total} decisions settled).`);
  L.push('Rules: build only what is listed. Anything else is out of scope until agreed. Ask before guessing.');
  L.push('');
  L.push('## Build these');
  for (const d of visibleDeliverables(b)) L.push(`- [ ] ${d.text}${d.receipt ? ` (source: ${q(d.receipt, mask)})` : ''}`);
  L.push('');
  L.push('## Agreed terms');
  const termSlots = new Set(tpl.slots.filter((s) => s.kind !== 'deliverable').map((s) => s.id));
  for (const i of items.filter((x) => termSlots.has(x.slot))) L.push(`- ${i.label} (source: ${receipt(i, mask)})`);
  L.push('');
  L.push('## Acceptance checks');
  const acc = items.filter((i) => i.slot === 'acceptance');
  if (acc.length) for (const i of acc) L.push(`- ${i.label}`);
  for (const d of visibleDeliverables(b)) L.push(`- "${d.text}" works as described and the client has seen it`);
  L.push('');
  L.push('## Open decisions (do not guess these)');
  const open = b.slots.filter((s) => s.status !== 'settled');
  if (!open.length) L.push('- None');
  for (const s of open) L.push(`- ${s.label} (${s.status})`);
  L.push('');
  L.push('## Out of scope');
  for (const s of b.scopeFence) L.push(`- ${s}`);
  return L.join('\n');
}
