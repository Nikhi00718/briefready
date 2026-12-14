// Client memory (docs/CLIENTS.md). When a brief names a client you have worked with before, the
// earlier briefs in this browser say what you agreed with them (payment terms, rounds of changes, who
// supplies the content …), each with its receipt, and how they paid. Nothing new is stored: the memory
// is worked out from the saved briefs, so deleting a brief or "Wipe all" forgets it too.
// Remembered terms are offered as proposals ("assumption" items) for this project, never as facts:
// the client confirms them when they sign, like any other proposal.
import { clone, recompute, trace } from './brief';
import { lateStatus } from './invoice';
import { template } from './projects';
import { rupees, signedAgreement } from './signoff';
import { localDay, uid } from './text';
import type { Lang } from './i18n';
import type { Brief, BriefItem } from './types';

/**
 * Decisions that are about the client, not the project: worth carrying to their next brief. Project
 * facts (website address, pages, deadline, budget) are not carried: they differ per project.
 */
export const CARRY_SLOTS = ['paymentTerms', 'revisions', 'content', 'copy', 'brand', 'maintenance', 'updates', 'files'] as const;

export interface RememberedTerm {
  slot: string;
  slotLabel: string;
  /** The settled item's label in the earlier brief, e.g. "Payment terms: 50% now, 50% on delivery". */
  label: string;
  /** Where it came from: the client's words or answer, in which brief and when. */
  receipt: string;
  briefId: string;
  briefTitle: string;
  at: string;
}

export interface ClientProfile {
  key: string;
  name: string;
  /** Earlier briefs with this client, newest first. */
  projects: { id: string; title: string; at: string; signed: boolean; price?: number; paid: number; billed: number }[];
  /** Latest settled value per carried decision, newest brief first. */
  terms: RememberedTerm[];
  payments: { invoices: number; paid: number; onTime: number; lateDaysAvg?: number; overdue: { number: string; due: number; daysLate: number; briefTitle: string }[] };
  changeOrders: { approved: number; total: number };
  /** The language they read in last time (docs/LANGUAGES.md), if not English. */
  lang?: Lang;
}

const HONORIFICS = /^(?:dr|mr|mrs|ms|miss|shri|smt|sri|prof)\.?\s+/i;

/** Who a brief is for, as a match key: case, spaces, honorifics and a trailing "ji" ignored. */
export function clientKey(name: string | undefined): string {
  const k = (name ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(HONORIFICS, '')
    .replace(/\s+ji$/, '')
    .trim();
  return k.length >= 3 ? k : '';
}

const day = (iso: string) => localDay(iso);
const one = (s: string) => s.replace(/\s+/g, ' ').trim();

function receiptOf(i: BriefItem, b: Brief): string {
  const where = `“${one(b.title)}”, ${day(b.updatedAt)}`;
  if (i.quote) return `their words “${one(i.quote.text).slice(0, 80)}” in ${where}`;
  if (i.answerRef) return `their answer, round ${i.answerRef.round}, in ${where}`;
  return `agreed in ${where}`;
}

/** Everything the earlier briefs say about this client; null when there is no earlier brief. */
export function clientProfile(briefs: Brief[], current: Brief, now = new Date()): ClientProfile | null {
  const key = clientKey(current.clientName);
  if (!key) return null;
  const past = briefs.filter((b) => b.id !== current.id && clientKey(b.clientName) === key).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (!past.length) return null;

  const terms: RememberedTerm[] = [];
  for (const slot of CARRY_SLOTS) {
    for (const b of past) {
      // Only what the client confirmed: their words, their answer, or a signed proposal.
      const signed = Boolean(signedAgreement(b));
      const item = b.items.find((i) => i.slot === slot && !i.changeOrder && (i.status === 'confirmed' || (i.status === 'assumption' && signed)));
      if (!item) continue;
      const label = template(b.projectType).slots.find((s) => s.id === slot)?.label ?? slot;
      terms.push({ slot, slotLabel: label, label: one(item.label), receipt: item.status === 'assumption' ? `signed in “${one(b.title)}”, ${day(b.updatedAt)}` : receiptOf(item, b), briefId: b.id, briefTitle: b.title, at: b.updatedAt });
      break;
    }
  }

  const invoices = past.flatMap((b) => (b.invoices ?? []).map((inv) => ({ inv, b })));
  const paid = invoices.filter((x) => x.inv.status === 'paid' && x.inv.paid);
  const lateDays = paid.map((x) => Math.max(0, Math.floor((Date.parse(x.inv.paid!.at) - Date.parse(x.inv.dueAt)) / 864e5)));
  const overdue = invoices
    .filter((x) => x.inv.status !== 'paid')
    .map((x) => ({ number: x.inv.number, due: x.inv.due, daysLate: lateStatus(x.inv, now).daysLate, briefTitle: x.b.title }))
    .filter((x) => x.daysLate > 0);
  const cos = past.flatMap((b) => (b.changeOrders ?? []).filter((c) => c.status === 'approved'));

  return {
    key,
    name: one(past[0].clientName),
    projects: past.map((b) => ({
      id: b.id,
      title: b.title,
      at: b.updatedAt,
      signed: Boolean(signedAgreement(b)),
      price: signedAgreement(b)?.price,
      billed: (b.invoices ?? []).reduce((s, i) => s + i.due, 0),
      paid: (b.invoices ?? []).filter((i) => i.status === 'paid').reduce((s, i) => s + (i.paid?.amount ?? i.due), 0),
    })),
    terms,
    payments: {
      invoices: invoices.length,
      paid: paid.length,
      onTime: lateDays.filter((d) => d === 0).length,
      lateDaysAvg: lateDays.length ? Math.round(lateDays.reduce((s, d) => s + d, 0) / lateDays.length) : undefined,
      overdue,
    },
    changeOrders: { approved: cos.length, total: cos.reduce((s, c) => s + c.lines.reduce((t, l) => t + l.amount, 0), 0) },
    ...(past.find((b) => b.clientLang && b.clientLang !== 'en')?.clientLang ? { lang: past.find((b) => b.clientLang && b.clientLang !== 'en')!.clientLang } : {}),
  };
}

/** Remembered terms this brief could use: its project type has the decision and it is still open. */
export function usableTerms(profile: ClientProfile, brief: Brief): RememberedTerm[] {
  const slots = new Set(template(brief.projectType).slots.map((s) => s.id));
  return profile.terms.filter((t) => slots.has(t.slot) && brief.slots.find((s) => s.id === t.slot)?.status !== 'settled' && !brief.items.some((i) => i.slot === t.slot && i.memory));
}

/** Add remembered terms as proposals for this project. The client confirms them by signing. */
export function applyClientMemory(input: Brief, terms: RememberedTerm[], now = new Date()): Brief {
  const brief = clone(input);
  const added: string[] = [];
  for (const t of terms) {
    if (brief.items.some((i) => i.slot === t.slot && i.memory)) continue;
    brief.items.push({ id: uid('it'), slot: t.slot, label: t.label, status: 'assumption', source: 'you', memory: { briefId: t.briefId, title: t.briefTitle, receipt: t.receipt } });
    added.push(t.slotLabel.toLowerCase());
  }
  if (added.length) trace(brief, 'guard', `Client memory: proposed ${added.join(', ')} as agreed with this client before. They confirm by signing.`, 'info', now);
  return recompute(brief);
}

/** One line on how the client has paid, for the card. */
export function paymentSummary(p: ClientProfile['payments']): string {
  if (!p.invoices) return 'No invoices yet.';
  const parts: string[] = [];
  if (p.paid) parts.push(p.onTime === p.paid ? `paid ${p.paid === 1 ? 'the invoice' : `all ${p.paid} invoices`} on time` : `paid ${p.paid} of ${p.invoices}, on average ${p.lateDaysAvg} day${p.lateDaysAvg === 1 ? '' : 's'} after the due date`);
  for (const o of p.overdue) parts.push(`${o.number} (${rupees(o.due)}) is ${o.daysLate} day${o.daysLate === 1 ? '' : 's'} overdue`);
  if (!parts.length) parts.push(`${p.invoices} invoice${p.invoices === 1 ? '' : 's'} not yet due`);
  return parts.join('; ').replace(/^./, (c) => c.toUpperCase()) + '.';
}
