// Delivery to payment (docs/INVOICE.md). The invoice is built from what the client approved — the
// signed price and approved change orders — with a UPI payment link. For a Udyam-registered
// freelancer it prints the MSMED Act payment terms and estimates the interest on late payment.
// An evidence pack collects the receipts if the client still does not pay.
//
// MSMED Act, 2006: Section 15 — a buyer pays by the agreed date, which cannot be more than 45 days
// from acceptance (15 days when nothing was agreed); Section 16 — after that, compound interest with
// monthly rests at three times the bank rate notified by the RBI. This is an estimate, not legal advice.
import { clone, trace } from './brief';
import { composeBilingual, tr, translateDoc, type Catalog, type Lang } from './i18n';
import { id, int, lang, LinkError, obj, relayRef, str, type RelayRef } from './links';
import { maskText } from './privacy';
import { buildQuote } from './pricing/quote';
import { sha256Hex } from './sha256';
import { rupees, signedAgreement } from './signoff';
import { localDay, uid } from './text';
import type { Brief, Invoice, PayeeProfile } from './types';

export const MSME_MAX_DAYS = 45;
export const MSME_DEFAULT_DAYS = 15;
export const UPI_RE = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,63}$/;
export const UDYAM_RE = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;
export const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const one = (s: string) => s.replace(/\s+/g, ' ').trim();
const day = (iso: string) => localDay(iso);

export interface ProfileCheck {
  ok: boolean;
  errors: Partial<Record<keyof PayeeProfile, string>>;
  profile: PayeeProfile;
}

/** Clean and check the payee profile. */
export function checkProfile(p: Partial<PayeeProfile>): ProfileCheck {
  const profile: PayeeProfile = {
    name: one(p.name ?? '').slice(0, 80),
    upi: (p.upi ?? '').trim(),
    udyam: p.udyam?.trim().toUpperCase() || undefined,
    gstin: p.gstin?.trim().toUpperCase() || undefined,
    bankRate: p.bankRate !== undefined && Number.isFinite(p.bankRate) && p.bankRate > 0 && p.bankRate < 30 ? p.bankRate : undefined,
  };
  const errors: ProfileCheck['errors'] = {};
  if (!profile.name) errors.name = 'Your name or business name is needed on the invoice.';
  if (!UPI_RE.test(profile.upi)) errors.upi = 'Enter your UPI ID, like yourname@okbank.';
  if (profile.udyam && !UDYAM_RE.test(profile.udyam)) errors.udyam = 'Udyam numbers look like UDYAM-KR-03-0012345.';
  if (profile.gstin && !GSTIN_RE.test(profile.gstin)) errors.gstin = 'A GSTIN has 15 characters, like 29ABCDE1234F1Z5.';
  return { ok: Object.keys(errors).length === 0, errors, profile };
}

/** What the client approved: the signed price (or the exact quote) plus approved change orders. */
export function billableLines(brief: Brief): { lines: { label: string; amount: number }[]; needsAmount: boolean } {
  const signed = signedAgreement(brief);
  const q = buildQuote(brief);
  const approved = (brief.changeOrders ?? []).filter((c) => c.status === 'approved');
  const coSum = approved.reduce((s, c) => s + c.lines.reduce((a, l) => a + l.amount, 0), 0);
  const lines: { label: string; amount: number }[] = [];
  let needsAmount = false;
  if (signed?.price !== undefined) {
    lines.push({ label: `Work as agreed (agreement ${signed.n}, signed by ${signed.signed!.name} on ${day(signed.signed!.at)})`, amount: signed.price });
  } else {
    const base: [number, number] = [q.total[0] - coSum, q.total[1] - coSum];
    if (Math.round(base[0]) === Math.round(base[1])) lines.push({ label: `Work as agreed${signed ? ` (agreement ${signed.n})` : ''}`, amount: Math.round(base[0]) });
    else {
      needsAmount = true;
      lines.push({ label: `Work as agreed${signed ? ` (agreement ${signed.n})` : ''}`, amount: 0 });
    }
  }
  for (const c of approved) lines.push({ label: `Change order ${c.n}: ${c.lines.map((l) => l.label).join(', ')}`, amount: c.lines.reduce((a, l) => a + l.amount, 0) });
  return { lines, needsAmount };
}

export interface InvoiceOptions {
  number: string;
  dueDays?: number;
  /** Override the amount for the main work line (when the brief has a range, not a fixed price). */
  amount?: number;
  advance?: number;
  gstRate?: number;
  /** The client's language: the invoice text is translated and fingerprinted with the English. */
  catalog?: Catalog;
}

/** The exact invoice text the client sees; its fingerprint travels with the link. */
export function invoiceText(brief: Brief, inv: Omit<Invoice, 'text' | 'hash'>): string {
  const L: string[] = [];
  L.push(`INVOICE ${inv.number}`);
  L.push(`Date: ${day(inv.issuedAt)}`);
  L.push(`From: ${inv.payee.name}${inv.payee.gstin ? ` · GSTIN ${inv.payee.gstin}` : ''}${inv.payee.udyam ? ` · Udyam ${inv.payee.udyam}` : ''}`);
  L.push(`To: ${one(brief.clientName) || 'Client'}`);
  L.push(`For: ${one(brief.title)}`);
  L.push('');
  inv.lines.forEach((l, i) => L.push(`${i + 1}. ${maskText(one(l.label))}: ${rupees(l.amount)}`));
  L.push(`Subtotal: ${rupees(inv.subtotal)}`);
  if (inv.gstRate > 0) L.push(`GST ${inv.gstRate}%: ${rupees(inv.gst)}`);
  if (inv.advance > 0) L.push(`Advance received: −${rupees(inv.advance)}`);
  L.push(`AMOUNT DUE: ${rupees(inv.due)}`);
  L.push('');
  const from = inv.basis === 'acceptance' && brief.delivery ? `delivery accepted by ${one(brief.delivery.by)} on ${day(brief.delivery.acceptedAt)}` : `the invoice date`;
  L.push(`Due by ${day(inv.dueAt)} (${inv.dueDays} days from ${from}).`);
  L.push(`Pay by UPI to ${inv.payee.upi} (${inv.payee.name}).`);
  if (inv.msme) {
    L.push('');
    L.push(
      `${inv.payee.name} is a micro or small enterprise registered on Udyam (${inv.payee.udyam}). Under Sections 15 and 16 of the MSMED Act, 2006, ` +
        `payment is due within the agreed period of not more than 45 days from acceptance; after that, compound interest with monthly rests ` +
        `at three times the bank rate notified by the RBI is payable.`,
    );
  }
  return L.join('\n');
}

/** Issue an invoice for what the client approved. */
export function createInvoice(input: Brief, payee: PayeeProfile, opts: InvoiceOptions, now = new Date()): Brief {
  const check = checkProfile(payee);
  if (!check.ok) throw new LinkError(Object.values(check.errors)[0]!);
  const brief = clone(input);
  const { lines, needsAmount } = billableLines(brief);
  if (needsAmount) {
    if (!opts.amount || !(opts.amount > 0)) throw new LinkError('The price is still a range. Enter the amount for the work.');
    lines[0].amount = Math.round(opts.amount);
  } else if (opts.amount && opts.amount > 0) lines[0].amount = Math.round(opts.amount);
  const msme = Boolean(check.profile.udyam);
  let dueDays = Math.round(opts.dueDays ?? MSME_DEFAULT_DAYS);
  if (!(dueDays >= 0)) dueDays = MSME_DEFAULT_DAYS;
  if (msme) dueDays = Math.min(dueDays, MSME_MAX_DAYS);
  const basis: Invoice['basis'] = brief.delivery ? 'acceptance' : 'issue';
  const from = basis === 'acceptance' ? new Date(brief.delivery!.acceptedAt) : now;
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  const gstRate = opts.gstRate && opts.gstRate > 0 && opts.gstRate <= 28 ? opts.gstRate : 0;
  const gst = Math.round((subtotal * gstRate) / 100);
  const advance = Math.max(0, Math.min(Math.round(opts.advance ?? 0), subtotal + gst));
  const draft: Omit<Invoice, 'text' | 'hash'> = {
    id: uid('inv'),
    number: one(opts.number).slice(0, 40) || 'INV-1',
    issuedAt: now.toISOString(),
    dueDays,
    dueAt: new Date(from.getTime() + dueDays * 864e5).toISOString(),
    basis,
    lines,
    subtotal,
    gstRate,
    gst,
    advance,
    due: subtotal + gst - advance,
    payee: check.profile,
    msme,
    status: 'issued',
  };
  const text = invoiceText(brief, draft);
  const translated = opts.catalog && opts.catalog.lang !== 'en' ? { lang: opts.catalog.lang, text: translateDoc(opts.catalog, text) } : undefined;
  const inv: Invoice = { ...draft, text, hash: sha256Hex(composeBilingual(text, translated)), ...(translated ? { translated } : {}) };
  (brief.invoices ??= []).push(inv);
  trace(brief, 'send', `Invoice ${inv.number} for ${rupees(inv.due)}, due ${day(inv.dueAt)}${msme ? ' (MSMED Act terms)' : ''}.`, 'info', now);
  return brief;
}

/** Standard UPI deep link (upi://pay) that opens the client's UPI app with the amount filled in. */
export function upiLink(inv: Invoice): string {
  const p = new URLSearchParams({ pa: inv.payee.upi, pn: inv.payee.name, am: inv.due.toFixed(2), cu: 'INR', tn: `${inv.number}`.slice(0, 50) });
  return `upi://pay?${p.toString().replace(/\+/g, '%20')}`;
}

export function markPaid(input: Brief, invId: string, paid: { amount: number; ref?: string }, now = new Date()): Brief {
  const brief = clone(input);
  const inv = brief.invoices?.find((i) => i.id === invId);
  if (!inv) return brief;
  inv.status = 'paid';
  inv.paid = { at: now.toISOString(), amount: Math.max(0, Math.round(paid.amount)), ref: one(paid.ref ?? '').slice(0, 80) };
  trace(brief, 'update', `Invoice ${inv.number} marked paid: ${rupees(inv.paid.amount)}${inv.paid.ref ? ` (ref ${inv.paid.ref})` : ''}.`, 'info', now);
  return brief;
}

/** Days past the due date, and the MSMED Act interest estimate when the bank rate is known. */
export function lateStatus(inv: Invoice, now = new Date()): { daysLate: number; interest?: number; annualRate?: number } {
  if (inv.status === 'paid') return { daysLate: 0 };
  const daysLate = Math.max(0, Math.floor((now.getTime() - Date.parse(inv.dueAt)) / 864e5));
  if (!inv.msme || !inv.payee.bankRate || daysLate === 0) return { daysLate };
  const annualRate = 3 * inv.payee.bankRate;
  const monthly = annualRate / 100 / 12;
  const months = Math.floor(daysLate / 30);
  const rest = daysLate - months * 30;
  const factor = Math.pow(1 + monthly, months) * (1 + monthly * (rest / 30));
  return { daysLate, interest: Math.round(inv.due * (factor - 1)), annualRate };
}

/** A polite reminder; after the due date it states the days late and, for MSMEs, the interest estimate. */
export function reminderMessage(brief: Brief, inv: Invoice, link: string, now = new Date(), cat?: Catalog): string {
  const s = lateStatus(inv, now);
  const name = brief.clientName ? ` ${one(brief.clientName)}` : '';
  if (cat && cat.lang !== 'en') {
    const v = { name, no: inv.number, amount: rupees(inv.due), date: day(inv.dueAt), link };
    if (s.daysLate === 0) return tr(cat, 'msg.payDue', v);
    const late = tr(cat, 'msg.payLate', { ...v, n: s.daysLate });
    return inv.msme ? late + (s.interest ? tr(cat, 'msg.payMsme', { amount: rupees(s.interest) }) : tr(cat, 'msg.payMsmeAny')) : late;
  }
  if (s.daysLate === 0) {
    return `Hi${name}! A gentle reminder that invoice ${inv.number} for ${rupees(inv.due)} is due on ${day(inv.dueAt)}. You can pay by UPI here: ${link}`;
  }
  let msg = `Hi${name}, invoice ${inv.number} for ${rupees(inv.due)} was due on ${day(inv.dueAt)} and is now ${s.daysLate} day${s.daysLate === 1 ? '' : 's'} late. Please pay by UPI here: ${link}`;
  if (inv.msme) {
    msg += s.interest
      ? ` As an Udyam-registered enterprise, interest under Section 16 of the MSMED Act now applies (about ${rupees(s.interest)} so far).`
      : ' As an Udyam-registered enterprise, interest under Section 16 of the MSMED Act applies to late payments.';
  }
  return msg;
}

export function recordReminder(input: Brief, invId: string, now = new Date()): Brief {
  const brief = clone(input);
  const inv = brief.invoices?.find((i) => i.id === invId);
  if (!inv) return brief;
  (inv.reminders ??= []).push(now.toISOString());
  trace(brief, 'send', `Reminder for invoice ${inv.number} (${lateStatus(inv, now).daysLate} days late).`, 'info', now);
  return brief;
}

/** Everything that shows what was agreed, delivered and billed, with fingerprints and dates. */
export function evidencePack(brief: Brief, now = new Date()): string {
  const L: string[] = [];
  L.push(`# Evidence pack: ${one(brief.title)}`);
  L.push('');
  L.push(`Prepared ${day(now.toISOString())} with BriefReady. Each text below is the exact text the client approved; its SHA-256 fingerprint was in the link they opened and in the reply they sent. Not legal advice.`);
  L.push('');
  const signedAgreements = (brief.agreements ?? []).filter((a) => a.signed);
  if (!signedAgreements.length) L.push('_No signed agreement in this browser._');
  for (const a of signedAgreements) {
    const what = a.kind === 'brief' ? `Agreement ${a.n}` : a.kind === 'change' ? `Change order (agreement ${a.n})` : `Delivery accepted (agreement ${a.n})`;
    L.push(`## ${what}`);
    L.push('');
    L.push(`- Approved by: ${a.signed!.name}`);
    L.push(`- Approved on: ${a.signed!.at}`);
    L.push(`- Recorded on: ${a.signed!.receivedAt}`);
    L.push(`- Fingerprint (SHA-256): \`${a.hash}\``);
    L.push('');
    L.push('```');
    // Exactly what was fingerprinted: the English text, plus the client's language when it was sent in one.
    L.push(composeBilingual(a.text, a.translated));
    L.push('```');
    L.push('');
  }
  for (const inv of brief.invoices ?? []) {
    const s = lateStatus(inv, now);
    L.push(`## Invoice ${inv.number}`);
    L.push('');
    L.push(`- Issued: ${inv.issuedAt}`);
    L.push(`- Due: ${inv.dueAt} (${inv.dueDays} days from ${inv.basis === 'acceptance' ? 'delivery acceptance' : 'issue'})`);
    L.push(`- Amount due: ${rupees(inv.due)}`);
    L.push(`- Status: ${inv.status === 'paid' ? `paid ${rupees(inv.paid!.amount)} on ${inv.paid!.at}${inv.paid!.ref ? ` (ref ${inv.paid!.ref})` : ''}` : s.daysLate ? `unpaid, ${s.daysLate} days late` : 'unpaid, not yet due'}`);
    if (inv.msme && s.interest) L.push(`- Interest estimate (MSMED Act s.16, ${s.annualRate}% a year, monthly rests): ${rupees(s.interest)}`);
    if (inv.reminders?.length) L.push(`- Reminders sent: ${inv.reminders.map(day).join(', ')}`);
    L.push(`- Fingerprint (SHA-256): \`${inv.hash}\``);
    L.push('');
    L.push('```');
    L.push(composeBilingual(inv.text, inv.translated));
    L.push('```');
    L.push('');
  }
  L.push('## The client\'s original message');
  L.push('');
  L.push('```');
  L.push(brief.original);
  L.push('```');
  L.push('');
  if ((brief.invoices ?? []).some((i) => i.msme && i.status !== 'paid')) {
    L.push('For unpaid dues to a Udyam-registered micro or small enterprise, a complaint can be filed on the MSME Samadhaan portal (samadhaan.msme.gov.in).');
  }
  return L.join('\n');
}

// ── client invoice link ────────────────────────────────────────────────────

export interface InvoiceRequest {
  v: 1;
  no: string;
  t: string;
  d: string;
  h: string;
  pa: string;
  pn: string;
  am: number;
  due: number;
  m?: 1;
  /** The client's language when the text carries a translation. */
  l?: Lang;
  /** The brief, so the client's "I've paid" can be matched to it. */
  b?: string;
  /** Answer relay: where the client's "I've paid" is sealed and sent (docs/SENDING.md). */
  x?: RelayRef;
}

export function invoiceRequest(brief: Brief, inv: Invoice): InvoiceRequest {
  // The project as printed on the invoice ("For: …"), so the page heading matches the text after a rename.
  const printed = /^For: (.+)$/m.exec(inv.text)?.[1];
  return { v: 1, no: inv.number, t: (printed ?? brief.title).slice(0, 140) || 'Invoice', d: composeBilingual(inv.text, inv.translated), h: inv.hash, pa: inv.payee.upi, pn: inv.payee.name, am: inv.due, due: Date.parse(inv.dueAt), ...(inv.msme ? { m: 1 as const } : {}), ...(inv.translated ? { l: inv.translated.lang } : {}), b: brief.id };
}

export function validateInvoiceRequest(raw: unknown): InvoiceRequest {
  const o = obj(raw);
  if (o.v !== 1) throw new LinkError('This link was made by a newer version of BriefReady.');
  const r: InvoiceRequest = {
    v: 1,
    no: str(o.no, 40, 'number'),
    t: str(o.t, 140, 'title'),
    d: str(o.d, 24000, 'text'),
    h: id(o.h, 'fingerprint', /^[0-9a-f]{64}$/),
    pa: str(o.pa, 330, 'UPI ID'),
    pn: str(o.pn, 80, 'payee'),
    am: int(o.am, 0, 1e9, 'amount'),
    due: int(o.due, 0, 8.64e15, 'due date'),
    ...(o.m === 1 ? { m: 1 as const } : {}),
    ...(o.l !== undefined ? { l: lang(o.l) } : {}),
    ...(o.b !== undefined ? { b: id(o.b, 'brief') } : {}),
    ...(o.x !== undefined ? { x: relayRef(o.x) } : {}),
  };
  if (!UPI_RE.test(r.pa)) throw new LinkError('Invalid link (UPI ID).');
  if (sha256Hex(r.d) !== r.h) throw new LinkError('This invoice link was changed after it was sent. Ask for a new one.');
  // The amount and UPI ID used for payment must be the ones printed in the fingerprinted text.
  if (!r.d.includes(`AMOUNT DUE: ${rupees(r.am)}`) || !r.d.includes(`Pay by UPI to ${r.pa} (${r.pn}).`)) throw new LinkError('This invoice link does not match its own text.');
  return r;
}

/** UPI deep link for the client page, from a checked request. */
export function upiLinkFor(r: InvoiceRequest): string {
  const p = new URLSearchParams({ pa: r.pa, pn: r.pn, am: r.am.toFixed(2), cu: 'INR', tn: r.no.slice(0, 50) });
  return `upi://pay?${p.toString().replace(/\+/g, '%20')}`;
}

// ── "I've paid" from the client (docs/INVOICE.md) ─────────────────────────────
// The client says they paid and may give the UPI reference. It is a claim, not proof: the freelancer checks
// their bank or UPI app and only then marks the invoice paid. Nothing is changed when it arrives.

export interface PaidReport {
  v: 1;
  /** Brief id. */
  b: string;
  /** Invoice number and fingerprint, so the report names exactly the invoice the client saw. */
  no: string;
  h: string;
  /** UPI transaction reference (UTR), when the client gives one. */
  ref?: string;
  at: number;
}

const UTR = /^[A-Za-z0-9-]{4,40}$/;

export function paidReport(req: InvoiceRequest, ref: string, now = Date.now()): PaidReport {
  if (!req.b) throw new LinkError('This invoice link cannot send a payment note.');
  const r = ref.replace(/\s+/g, '').slice(0, 40);
  if (r && !UTR.test(r)) throw new LinkError('The UPI reference has only letters and numbers.');
  return { v: 1, b: req.b, no: req.no, h: req.h, ...(r ? { ref: r } : {}), at: now };
}

export function validatePaidReport(raw: unknown): PaidReport {
  const o = obj(raw);
  if (o.v !== 1) throw new LinkError('This note was made by a newer version of BriefReady.');
  const ref = o.ref === undefined ? undefined : str(o.ref, 40, 'reference');
  if (ref !== undefined && !UTR.test(ref)) throw new LinkError('Invalid note (reference).');
  return { v: 1, b: id(o.b, 'brief'), no: str(o.no, 40, 'number'), h: id(o.h, 'fingerprint', /^[0-9a-f]{64}$/), ...(ref ? { ref } : {}), at: int(o.at, 0, 8.64e15, 'time') };
}

export type PaidCheck = { ok: true; invoice: Invoice } | { ok: false; reason: string };

export function checkPaidReport(brief: Brief, r: PaidReport): PaidCheck {
  if (r.b !== brief.id) return { ok: false, reason: 'This note is for another brief.' };
  const invoice = brief.invoices?.find((i) => i.number === r.no);
  if (!invoice) return { ok: false, reason: `Invoice ${r.no} is not in this brief.` };
  if (invoice.hash !== r.h) return { ok: false, reason: 'This note is for an older version of the invoice.' };
  if (invoice.status === 'paid') return { ok: false, reason: `Invoice ${r.no} is already marked paid.` };
  return { ok: true, invoice };
}
