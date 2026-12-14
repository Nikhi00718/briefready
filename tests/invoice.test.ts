// Delivery to payment (docs/INVOICE.md): delivery acceptance, invoice, UPI link, MSMED terms, evidence pack.
import { describe, expect, it } from 'vitest';
import {
  analyze,
  applySignReply,
  billableLines,
  checkChange,
  checkProfile,
  createInvoice,
  createSignoff,
  decodePayload,
  draftChangeOrder,
  encodePayload,
  evidencePack,
  invoiceRequest,
  localDay,
  lateStatus,
  markPaid,
  reminderMessage,
  requestDelivery,
  sendChangeOrder,
  setDeliverable,
  signReply,
  upiLink,
  upiLinkFor,
  validateInvoiceRequest,
  validateSignRequest,
  paidReport,
  validatePaidReport,
  checkPaidReport,
  type Brief,
  type PayeeProfile,
} from '../src/engine';
import { BAKERY, CLEAR_WEBSITE } from './fixtures';
import { openMessage, randomSecret, relayFor, sealMessage } from '../src/engine/relay';

const PAYEE: PayeeProfile = { name: 'Nikhil Studio', upi: 'nikhil@okaxis', udyam: 'UDYAM-KR-03-0012345', bankRate: 5.5 };
const D = (s: string) => new Date(s);

function signedBrief(): Brief {
  const { brief, request } = createSignoff(analyze({ text: CLEAR_WEBSITE }), { price: 25500 }, D('2026-12-01T10:00:00Z'));
  return applySignReply(brief, signReply(request, 'approve', 'Dr. Meera', '', Date.parse('2026-12-01T11:00:00Z')), D('2026-12-01T12:00:00Z'));
}

function accepted(b: Brief, at = '2026-12-20T10:00:00Z'): Brief {
  for (const d of b.deliverables) b = setDeliverable(b, d.id, { done: true });
  const { brief, request } = requestDelivery(b, D(at));
  return applySignReply(brief, signReply(request, 'approve', 'Dr. Meera', '', Date.parse(at)), D(at));
}

describe('payee profile', () => {
  it('checks UPI ID, Udyam and GSTIN formats', () => {
    expect(checkProfile(PAYEE).ok).toBe(true);
    expect(checkProfile({ ...PAYEE, upi: 'nikhil' }).errors.upi).toBeDefined();
    expect(checkProfile({ ...PAYEE, udyam: 'UDYAM-123' }).errors.udyam).toBeDefined();
    expect(checkProfile({ ...PAYEE, gstin: '29ABCDE1234F1Z5' }).ok).toBe(true);
    expect(checkProfile({ ...PAYEE, gstin: 'XYZ' }).errors.gstin).toBeDefined();
    expect(checkProfile({ ...PAYEE, name: ' ' }).errors.name).toBeDefined();
    expect(checkProfile({ ...PAYEE, udyam: 'udyam-kr-03-0012345' }).profile.udyam).toBe('UDYAM-KR-03-0012345');
  });
});

describe('delivery acceptance', () => {
  it('the client accepts the exact delivery note; payment terms count from that day', () => {
    let b = signedBrief();
    b = setDeliverable(b, b.deliverables[0].id, { done: true });
    const { brief, request } = requestDelivery(b, D('2026-12-20T10:00:00Z'));
    expect(request.k).toBe('delivery');
    expect(request.d).toMatch(/^DELIVERY: /);
    expect(request.d).toContain('[x] 1.');
    expect(request.d).toContain('(not yet delivered)');
    expect(request.d).toContain('signed by Dr. Meera');
    const after = applySignReply(brief, signReply(validateSignRequest(request), 'approve', 'Dr. Meera', '', Date.parse('2026-12-20T11:00:00Z')));
    expect(after.delivery).toMatchObject({ by: 'Dr. Meera', acceptedAt: '2026-12-20T11:00:00.000Z' });
  });
});

describe('invoice', () => {
  it('bills the signed price and approved change orders, minus the advance, due 15 days after acceptance', () => {
    let b = signedBrief();
    b = checkChange(b, 'Can you also add an online store?');
    b = draftChangeOrder(b, b.changeChecks[0].id);
    const sent = sendChangeOrder(b, b.changeOrders![0].id);
    b = applySignReply(sent.brief, signReply(sent.request, 'approve', 'Dr. Meera'));
    b = accepted(b);
    expect(billableLines(b).lines.map((l) => l.amount)).toEqual([25500, 12000]);
    b = createInvoice(b, PAYEE, { number: 'INV-2026-001', advance: 12750 }, D('2026-12-21T09:00:00Z'));
    const inv = b.invoices![0];
    expect(inv.subtotal).toBe(37500);
    expect(inv.due).toBe(24750);
    expect(inv.basis).toBe('acceptance');
    expect(inv.dueAt.slice(0, 10)).toBe('2027-01-04');
    expect(inv.text).toContain('AMOUNT DUE: ₹24,750');
    expect(inv.text).toContain('Sections 15 and 16 of the MSMED Act, 2006');
    expect(inv.text).toContain('delivery accepted by Dr. Meera on 2026-12-20');
  });
  it('Udyam-registered: payment days are capped at 45', () => {
    const b = createInvoice(accepted(signedBrief()), PAYEE, { number: 'INV-1', dueDays: 90 });
    expect(b.invoices![0].dueDays).toBe(45);
    const plain = createInvoice(accepted(signedBrief()), { ...PAYEE, udyam: undefined }, { number: 'INV-1', dueDays: 60 });
    expect(plain.invoices![0].dueDays).toBe(60);
    expect(plain.invoices![0].text).not.toContain('MSMED');
  });
  it('adds GST when a rate is given', () => {
    const b = createInvoice(signedBrief(), { ...PAYEE, gstin: '29ABCDE1234F1Z5' }, { number: 'INV-1', gstRate: 18 });
    expect(b.invoices![0]).toMatchObject({ subtotal: 25500, gst: 4590, due: 30090 });
    expect(b.invoices![0].text).toContain('GSTIN 29ABCDE1234F1Z5');
  });
  it('a price range needs the amount from you; a bad UPI ID is refused', () => {
    const b = analyze({ text: BAKERY });
    expect(billableLines(b).needsAmount).toBe(true);
    expect(() => createInvoice(b, PAYEE, { number: 'INV-1' })).toThrow(/still a range/);
    expect(createInvoice(b, PAYEE, { number: 'INV-1', amount: 30000 }).invoices![0].due).toBe(30000);
    expect(() => createInvoice(b, { ...PAYEE, upi: 'bad' }, { number: 'INV-1', amount: 1 })).toThrow(/UPI/);
  });
  it('the UPI link opens the payment with the exact amount and invoice number', () => {
    const inv = createInvoice(signedBrief(), PAYEE, { number: 'INV-2026-001' }).invoices![0];
    expect(upiLink(inv)).toBe('upi://pay?pa=nikhil%40okaxis&pn=Nikhil%20Studio&am=25500.00&cu=INR&tn=INV-2026-001');
  });
});

describe('client invoice link', () => {
  it('round-trips and is checked against its fingerprint, amount and UPI ID', async () => {
    const b = createInvoice(signedBrief(), PAYEE, { number: 'INV-1' });
    const req = invoiceRequest(b, b.invoices![0]);
    const back = validateInvoiceRequest(await decodePayload(await encodePayload(req)));
    expect(upiLinkFor(back)).toBe(upiLink(b.invoices![0]));
    expect(() => validateInvoiceRequest({ ...req, pa: 'thief@okbank' })).toThrow(/does not match/);
    expect(() => validateInvoiceRequest({ ...req, am: 1 })).toThrow(/does not match/);
    expect(() => validateInvoiceRequest({ ...req, d: req.d.replace('25,500', '2,550') })).toThrow(/changed after it was sent/);
  });
});

describe("client says I've paid", () => {
  async function linked() {
    const b = createInvoice(signedBrief(), PAYEE, { number: 'INV-7' });
    const ref = await relayFor(randomSecret(), b.id);
    const req = validateInvoiceRequest(await decodePayload(await encodePayload({ ...invoiceRequest(b, b.invoices![0]), x: ref })));
    return { b, req, ref };
  }

  it('travels sealed through the relay and names the exact invoice; nothing changes until the freelancer marks it', async () => {
    const { b, req, ref } = await linked();
    expect(req.b).toBe(b.id);
    expect(req.x).toEqual(ref);
    const sealed = await sealMessage(ref, { kind: 'p', payload: await encodePayload(paidReport(req, ' 4123 5678 9012 ', 1000)) });
    const msg = await openMessage(ref, sealed);
    expect(msg.kind).toBe('p');
    const note = validatePaidReport(await decodePayload(msg.payload));
    expect(note).toMatchObject({ b: b.id, no: 'INV-7', ref: '412356789012' });
    const c = checkPaidReport(b, note);
    expect(c.ok).toBe(true);
    expect(b.invoices![0].status).toBe('issued');
    const paid = markPaid(b, b.invoices![0].id, { amount: b.invoices![0].due, ref: note.ref });
    expect(checkPaidReport(paid, note)).toEqual({ ok: false, reason: 'Invoice INV-7 is already marked paid.' });
  });

  it('rejects notes for another brief, an older invoice or with a strange reference', async () => {
    const { b, req } = await linked();
    const note = paidReport(req, '');
    expect(note.ref).toBeUndefined();
    expect(checkPaidReport({ ...b, id: 'b_other' }, note).ok).toBe(false);
    expect(checkPaidReport(b, { ...note, h: '0'.repeat(64) }).ok).toBe(false);
    expect(checkPaidReport(b, { ...note, no: 'INV-9' }).ok).toBe(false);
    expect(() => paidReport(req, '<script>')).toThrow();
    expect(() => validatePaidReport({ ...note, ref: 'a b' })).toThrow();
    expect(() => paidReport({ ...req, b: undefined }, '')).toThrow();
  });
});

describe('late payment', () => {
  it('counts days late and estimates MSMED interest at three times the bank rate, compounded monthly', () => {
    const b = createInvoice(accepted(signedBrief()), PAYEE, { number: 'INV-1' }, D('2026-12-21T09:00:00Z'));
    const inv = b.invoices![0];
    expect(lateStatus(inv, D('2027-01-01T00:00:00Z')).daysLate).toBe(0);
    const s = lateStatus(inv, new Date(Date.parse(inv.dueAt) + 60 * 864e5));
    expect(s.daysLate).toBe(60);
    expect(s.annualRate).toBeCloseTo(16.5, 5);
    const m = 0.165 / 12;
    expect(s.interest).toBe(Math.round(25500 * ((1 + m) ** 2 - 1)));
    expect(lateStatus({ ...inv, payee: { ...inv.payee, bankRate: undefined } }, new Date(Date.parse(inv.dueAt) + 60 * 864e5)).interest).toBeUndefined();
    expect(lateStatus(markPaid(b, inv.id, { amount: 25500 }).invoices![0], new Date(Date.parse(inv.dueAt) + 60 * 864e5)).daysLate).toBe(0);
  });
  it('the reminder is polite before the due date and states days late and interest after it', () => {
    const b = createInvoice(accepted(signedBrief()), PAYEE, { number: 'INV-1' }, D('2026-12-21T09:00:00Z'));
    const inv = b.invoices![0];
    expect(reminderMessage(b, inv, 'LINK', D('2026-12-25T00:00:00Z'))).toMatch(/gentle reminder/);
    const late = reminderMessage(b, inv, 'LINK', new Date(Date.parse(inv.dueAt) + 31 * 864e5));
    expect(late).toMatch(/31 days late/);
    expect(late).toMatch(/Section 16 of the MSMED Act/);
  });
});

describe('evidence pack', () => {
  it('holds every approved text with its fingerprint, the invoice status and the original message', () => {
    let b = createInvoice(accepted(signedBrief()), PAYEE, { number: 'INV-1' }, D('2026-12-21T09:00:00Z'));
    const inv = b.invoices![0];
    const pack = evidencePack(b, new Date(Date.parse(inv.dueAt) + 40 * 864e5));
    expect(pack).toContain('## Agreement 1');
    expect(pack).toContain('## Delivery accepted');
    expect(pack).toContain(b.agreements![0].hash);
    expect(pack).toContain('unpaid, 40 days late');
    expect(pack).toContain('MSME Samadhaan');
    expect(pack).toContain(CLEAR_WEBSITE);
    b = markPaid(b, inv.id, { amount: 25500, ref: 'UTR123' });
    expect(evidencePack(b)).toContain('paid ₹25,500');
  });
});

describe('invoice title', () => {
  it('the client invoice page names the project as printed on the invoice, even after a rename', () => {
    const b = createInvoice(signedBrief(), PAYEE, { number: 'INV-1' });
    const renamed = { ...b, title: 'Smile Care website' };
    expect(invoiceRequest(renamed, renamed.invoices![0]).t).toBe(b.title);
    expect(b.invoices![0].text).toContain(`For: ${b.title}`);
  });
});

describe('dates in documents', () => {
  it('use the local calendar date, not UTC (an invoice made at 02:57 IST on 9 Dec says 9 Dec)', () => {
    const lateNight = new Date(2026, 11, 9, 2, 57); // local time, whatever the machine's zone
    expect(localDay(lateNight)).toBe('2026-12-09');
    const b = createInvoice(signedBrief(), PAYEE, { number: 'INV-1' }, lateNight);
    expect(b.invoices![0].text).toContain('Date: 2026-12-09');
  });
});
