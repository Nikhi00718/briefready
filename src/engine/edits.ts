// Freelancer edits (FR-22 … FR-24). Edits mark items as the freelancer's; new
// items start as "assumption" until the client confirms (Round 1 plan:
// "Your additions are marked Assumption"). Number Guard re-checks edited labels.
import { clone, recompute, trace } from './brief';
import { numberGuard } from './numbers';
import { lockProposals } from './quoteLock';
import { template } from './projects';
import { langEnglish, type Lang } from './i18n';
import { uid } from './text';
import type { AiProposal, Brief, BriefItem, Status } from './types';

export function editItem(input: Brief, id: string, patch: { label?: string; status?: Status; slot?: string }): { brief: Brief; warning?: string } {
  const brief = clone(input);
  const item = brief.items.find((i) => i.id === id);
  if (!item) return { brief };
  let warning: string | undefined;
  if (patch.label !== undefined) {
    item.label = patch.label.slice(0, 200);
    if (item.quote) {
      const g = numberGuard(item.label, item.quote.text);
      if (!g.ok) warning = `Number Guard: ${g.problems.join('; ')}. The item is now marked as your assumption.`;
    }
  }
  if (patch.slot !== undefined) item.slot = patch.slot;
  if (patch.status !== undefined) item.status = patch.status;
  item.edited = true;
  if (warning && item.status === 'confirmed') item.status = 'assumption';
  if (item.status === 'confirmed' && item.source !== 'client-answer') item.source = item.quote ? item.source : 'you';
  if (patch.status === 'confirmed' && item.note?.startsWith('vague')) {
    item.source = 'you';
    trace(brief, 'update', `You marked "${item.quote?.text ?? item.label}" as clear enough.`);
  }
  return { brief: recompute(brief), warning };
}

export function addItem(input: Brief, slot: string, label: string, status: Status = 'assumption'): Brief {
  const brief = clone(input);
  const item: BriefItem = { id: uid('it'), slot, label: label.slice(0, 200), status, source: 'you', edited: true };
  brief.items.push(item);
  return recompute(brief);
}

export function removeItem(input: Brief, id: string): Brief {
  const brief = clone(input);
  brief.items = brief.items.filter((i) => i.id !== id);
  brief.deliverables = brief.deliverables.filter((d) => d.fromItemId !== id);
  return recompute(brief);
}

export function setDeliverable(input: Brief, id: string, patch: { text?: string; done?: boolean }): Brief {
  const brief = clone(input);
  const d = brief.deliverables.find((x) => x.id === id);
  if (!d) return brief;
  if (patch.done !== undefined) d.done = patch.done;
  if (patch.text !== undefined) {
    d.text = patch.text.slice(0, 200);
    d.auto = false; // a hand-edited line is kept as written
  }
  brief.updatedAt = new Date().toISOString();
  return brief;
}

export function addDeliverable(input: Brief, text: string): Brief {
  const brief = clone(input);
  brief.deliverables.push({ id: uid('d'), text: text.slice(0, 200), done: false, receipt: 'added by you', auto: false });
  return brief;
}

export function removeDeliverable(input: Brief, id: string): Brief {
  const brief = clone(input);
  const d = brief.deliverables.find((x) => x.id === id);
  brief.deliverables = brief.deliverables.filter((x) => x.id !== id);
  // Keep an auto line from coming back: drop the item link by converting the item to a note.
  if (d?.fromItemId) {
    const item = brief.items.find((i) => i.id === d.fromItemId);
    if (item) brief.deliverables.push({ id: uid('d'), text: '', done: false, auto: false, fromItemId: item.id, receipt: 'removed' });
  }
  return brief;
}

export function setScopeFence(input: Brief, lines: string[]): Brief {
  const brief = clone(input);
  brief.scopeFence = lines.map((l) => l.slice(0, 200)).filter((l) => l.trim());
  brief.scopeFenceEdited = true;
  return brief;
}

/** The language the client reads questions, agreements and invoices in. English clears it. */
export function setClientLang(input: Brief, lang: Lang, now = new Date()): Brief {
  const brief = clone(input);
  if ((brief.clientLang ?? 'en') === lang) return brief;
  if (lang === 'en') delete brief.clientLang;
  else brief.clientLang = lang;
  trace(brief, 'plan', `Client's language set to ${langEnglish(lang)}: questions, agreements and invoices go out in ${langEnglish(lang)} with the English alongside.`, 'info', now);
  brief.updatedAt = now.toISOString();
  return brief;
}

export function setMeta(input: Brief, patch: Partial<Pick<Brief, 'title' | 'notes' | 'clientName' | 'freelancerName' | 'documentOverride'>>): Brief {
  const brief = clone(input);
  if (patch.title !== undefined) brief.title = patch.title.slice(0, 120);
  if (patch.notes !== undefined) brief.notes = patch.notes.slice(0, 5000);
  if (patch.clientName !== undefined) brief.clientName = patch.clientName.slice(0, 80);
  if (patch.freelancerName !== undefined) brief.freelancerName = patch.freelancerName.slice(0, 80);
  if (patch.documentOverride !== undefined) brief.documentOverride = patch.documentOverride === null ? null : patch.documentOverride.slice(0, 50000);
  brief.updatedAt = new Date().toISOString();
  return brief;
}

/** Live Rupee Quote: set the freelancer's own rates (rate id → amount). Unknown ids and bad numbers are dropped. */
export function setRates(input: Brief, rates: Record<string, number> | undefined, now = new Date()): Brief {
  const brief = clone(input);
  if (!rates) delete brief.rates;
  else {
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(rates)) if (/^[\w-]{1,40}$/.test(k) && Number.isFinite(v) && v >= 0 && v <= 1e8) clean[k] = Math.round(v);
    brief.rates = clean;
  }
  return recompute(brief, now);
}

/** Merge AI proposals through Quote Lock (FR-27, ADR-0002). */
export function mergeAiProposals(input: Brief, proposals: AiProposal[], now = new Date()): Brief {
  const brief = clone(input);
  const tpl = template(brief.projectType);
  const res = lockProposals(brief.original, tpl, proposals, brief.items, brief.notWanted);
  brief.items.push(...res.accepted, ...res.blocked);
  brief.aiUsed = true;
  trace(brief, 'ai', `AI second read proposed ${proposals.length} item(s) from the masked message.`, 'info', now);
  trace(
    brief,
    'verify',
    `Quote Lock: ${res.accepted.length} passed, ${res.blocked.length} blocked, ${res.duplicates} already found by rules.`,
    res.blocked.length ? 'block' : 'info',
    now,
  );
  return recompute(brief, now);
}
