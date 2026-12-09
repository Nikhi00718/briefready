// Waiting-on board and gentle follow-ups (docs/FOLLOWUPS.md). Everything a brief is waiting for from
// the client: answers to a round, a signature, a change-order approval, delivery acceptance, payment.
// Each waiting item gets at most one reminder, offered only after a few quiet days, drafted here and
// sent by the freelancer (copy or WhatsApp); invoices keep their own reminder flow (docs/INVOICE.md).
// Pure functions; links are built by the UI from the same payloads the first message carried.
import { clone, LINK_DAYS, trace } from './brief';
import { tr, type Catalog } from './i18n';
import { lateStatus, recordReminder, reminderMessage } from './invoice';
import { changeOrderDays, rupees, workDays } from './signoff';
import type { Agreement, Brief, Invoice } from './types';

export type WaitKind = 'answers' | 'signoff' | 'change' | 'delivery' | 'payment';

export interface WaitItem {
  /** Stable per waiting item: one reminder per key. */
  key: string;
  kind: WaitKind;
  briefId: string;
  title: string;
  /** What the client still has to do. */
  label: string;
  /** When it was sent (for payment: when the invoice was issued). */
  since: string;
  /** Whole days since it was sent. */
  days: number;
  expiresAt?: string;
  /** Agreement number or invoice id the link is built from. */
  ref: { agreement?: number; invoice?: string };
  dueAt?: string;
  daysLate?: number;
  nudge: NudgeState;
}

export type NudgeState =
  /** Too soon: a reminder is offered from this date. */
  | { state: 'wait'; from: string }
  | { state: 'ready' }
  | { state: 'sent'; at: string }
  /** The link expired: send a new one rather than a reminder. */
  | { state: 'expired' };

/** Quiet days before a reminder is offered. */
export const NUDGE_AFTER_DAYS: Record<Exclude<WaitKind, 'payment'>, number> = { answers: 2, signoff: 3, change: 2, delivery: 3 };
/** Invoices: remind from 2 days before the due date, then at most once a week. */
export const PAYMENT_LEAD_DAYS = 2;
export const PAYMENT_REPEAT_DAYS = 7;

const DAY = 864e5;
const one = (s: string) => s.replace(/\s+/g, ' ').trim();
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function nudgeFor(brief: Brief, key: string, kind: Exclude<WaitKind, 'payment'>, since: string, expiresAt: string | undefined, now: Date): NudgeState {
  const sent = (brief.nudges ?? []).find((n) => n.key === key);
  if (sent) return { state: 'sent', at: sent.at };
  if (expiresAt && Date.parse(expiresAt) <= now.getTime()) return { state: 'expired' };
  const from = Date.parse(since) + NUDGE_AFTER_DAYS[kind] * DAY;
  return now.getTime() >= from ? { state: 'ready' } : { state: 'wait', from: new Date(from).toISOString() };
}

function paymentNudge(inv: Invoice, now: Date): NudgeState {
  const last = inv.reminders?.[inv.reminders.length - 1];
  if (last && now.getTime() - Date.parse(last) < PAYMENT_REPEAT_DAYS * DAY) return { state: 'sent', at: last };
  const from = Math.max(Date.parse(inv.dueAt) - PAYMENT_LEAD_DAYS * DAY, last ? Date.parse(last) + PAYMENT_REPEAT_DAYS * DAY : 0);
  return now.getTime() >= from ? { state: 'ready' } : { state: 'wait', from: new Date(from).toISOString() };
}

const live = (a: Agreement) => !a.signed && !a.declined && !a.revoked;

/** Everything this brief is waiting for from the client, oldest first. */
export function waitingOn(brief: Brief, now = new Date()): WaitItem[] {
  const out: WaitItem[] = [];
  const base = { briefId: brief.id, title: brief.title };
  const days = (since: string) => Math.max(0, Math.floor((now.getTime() - Date.parse(since)) / DAY));

  const ag = brief.agent;
  if (ag.state === 'awaiting-client' && ag.linkNonce && ag.linkExpires) {
    const sentQs = brief.questions.filter((q) => q.status === 'sent' && q.round === ag.round);
    // The link lasts LINK_DAYS from sharing, so the share time is its expiry minus that.
    const since = new Date(Date.parse(ag.linkExpires) - LINK_DAYS * DAY).toISOString();
    const key = `answers:${ag.round}:${ag.linkNonce.slice(0, 8)}`;
    out.push({
      ...base,
      key,
      kind: 'answers',
      label: `Answers to round ${ag.round} (${plural(sentQs.length, 'question')})`,
      since,
      days: days(since),
      expiresAt: ag.linkExpires,
      ref: {},
      nudge: nudgeFor(brief, key, 'answers', since, ag.linkExpires, now),
    });
  }

  for (const a of brief.agreements ?? []) {
    if (!live(a)) continue;
    const kind: WaitKind = a.kind === 'brief' ? 'signoff' : a.kind === 'change' ? 'change' : 'delivery';
    const co = a.kind === 'change' ? brief.changeOrders?.find((c) => c.id === a.changeOrderId) : undefined;
    const label =
      kind === 'signoff' ? `Signature on agreement ${a.n}` : kind === 'change' ? `Approval of change order ${co?.n ?? '?'}` : 'Acceptance of the delivery';
    const key = `agreement:${a.n}:${a.nonce.slice(0, 8)}`;
    out.push({ ...base, key, kind, label, since: a.at, days: days(a.at), expiresAt: a.expires, ref: { agreement: a.n }, nudge: nudgeFor(brief, key, kind, a.at, a.expires, now) });
  }

  for (const inv of brief.invoices ?? []) {
    if (inv.status === 'paid') continue;
    const late = lateStatus(inv, now).daysLate;
    out.push({
      ...base,
      key: `invoice:${inv.id}`,
      kind: 'payment',
      label: `Payment of invoice ${inv.number} (${rupees(inv.due)})`,
      since: inv.issuedAt,
      days: days(inv.issuedAt),
      ref: { invoice: inv.id },
      dueAt: inv.dueAt,
      daysLate: late,
      nudge: paymentNudge(inv, now),
    });
  }
  return out.sort((x, y) => x.since.localeCompare(y.since));
}

/** Waiting items across briefs: reminders due first, then the longest waits. */
export function waitingBoard(briefs: Brief[], now = new Date()): WaitItem[] {
  const rank = (i: WaitItem) => (i.nudge.state === 'ready' ? 0 : i.nudge.state === 'expired' ? 1 : 2);
  return briefs
    .flatMap((b) => waitingOn(b, now))
    .sort((x, y) => rank(x) - rank(y) || (y.daysLate ?? 0) - (x.daysLate ?? 0) || y.days - x.days);
}

/** The reminder text: short, polite, the same link again, and what happens next. */
export function nudgeMessage(brief: Brief, item: WaitItem, link: string, now = new Date(), cat?: Catalog): string {
  if (cat && cat.lang !== 'en') return localNudge(brief, item, link, now, cat);
  const hi = `Hi${brief.clientName ? ` ${one(brief.clientName).split(' ')[0]}` : ''}!`;
  const what = one(brief.title) || 'the project';
  switch (item.kind) {
    case 'answers': {
      const n = brief.questions.filter((q) => q.status === 'sent' && q.round === brief.agent.round).length;
      return `${hi} Just checking in on the ${plural(n, 'quick question')} about ${what}. ${n === 1 ? 'It takes' : 'They take'} about a minute, and "Not sure" is a fine answer: ${link}\nOnce I have your answers I can confirm the price and dates.`;
    }
    case 'signoff':
      return `${hi} A gentle reminder: the agreement for ${what} is ready for you to read and sign: ${link}\nIf anything should change, you can ask from the same page. I'll start once it's signed.`;
    case 'change': {
      const a = brief.agreements?.find((x) => x.n === item.ref.agreement);
      const co = brief.changeOrders?.find((c) => c.id === a?.changeOrderId);
      const sum = co ? co.lines.reduce((s, l) => s + l.amount, 0) : 0;
      const d = co ? changeOrderDays(co) : undefined;
      const cost = co ? ` (${rupees(sum)}${d !== undefined ? `, about ${workDays(d)}` : ''})` : '';
      return `${hi} Change order ${co?.n ?? ''} for ${what}${cost} is waiting for your OK: ${link}\nI'll start that work once you approve; everything else carries on as agreed.`;
    }
    case 'delivery':
      return `${hi} ${what} is delivered. Could you check the list and accept it here? ${link}\nIf something is missing, you can say so on the same page.`;
    case 'payment': {
      const inv = brief.invoices?.find((i) => i.id === item.ref.invoice);
      return inv ? reminderMessage(brief, inv, link, now) : '';
    }
  }
}

/** The same reminders in the client's language (docs/LANGUAGES.md). */
function localNudge(brief: Brief, item: WaitItem, link: string, now: Date, cat: Catalog): string {
  const name = brief.clientName ? ` ${one(brief.clientName).split(' ')[0]}` : '';
  const title = one(brief.title) || tr(cat, 'doc.iWork');
  switch (item.kind) {
    case 'answers':
      return tr(cat, 'msg.nudgeAnswers', { name, title, link, n: brief.questions.filter((q) => q.status === 'sent' && q.round === brief.agent.round).length });
    case 'signoff':
      return tr(cat, 'msg.nudgeSignoff', { name, title, link });
    case 'change': {
      const a = brief.agreements?.find((x) => x.n === item.ref.agreement);
      const co = brief.changeOrders?.find((c) => c.id === a?.changeOrderId);
      const amount = rupees(co ? co.lines.reduce((s, l) => s + l.amount, 0) : 0);
      const d = co ? changeOrderDays(co) : undefined;
      return d !== undefined
        ? tr(cat, 'msg.nudgeChangeDays', { name, title, link, n: co?.n ?? '', amount, days: d === 1 ? tr(cat, 'doc.day') : tr(cat, 'doc.days', { n: d }) })
        : tr(cat, 'msg.nudgeChange', { name, title, link, n: co?.n ?? '', amount });
    }
    case 'delivery':
      return tr(cat, 'msg.nudgeDelivery', { name, title, link });
    case 'payment': {
      const inv = brief.invoices?.find((i) => i.id === item.ref.invoice);
      return inv ? reminderMessage(brief, inv, link, now, cat) : '';
    }
  }
}

/** Record that you sent the reminder for a waiting item. Invoices use their own reminder record. */
export function recordNudge(input: Brief, item: WaitItem, now = new Date()): Brief {
  if (item.kind === 'payment') return item.ref.invoice ? recordReminder(input, item.ref.invoice, now) : input;
  const brief = clone(input);
  if ((brief.nudges ?? []).some((n) => n.key === item.key)) return brief;
  (brief.nudges ??= []).push({ key: item.key, at: now.toISOString() });
  trace(brief, 'send', `Reminder sent by you: ${item.label.charAt(0).toLowerCase()}${item.label.slice(1)}, after ${plural(item.days, 'day')}.`, 'info', now);
  return brief;
}
