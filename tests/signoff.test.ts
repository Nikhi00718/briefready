// Sign-off and change orders (docs/SIGNOFF.md).
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  addItem,
  agreementText,
  analyze,
  applySignReply,
  buildQuote,
  changeOrderDays,
  changeOrderText,
  changesSinceSigned,
  checkChange,
  checkSignReply,
  createSignoff,
  decodePayload,
  draftChangeOrder,
  editChangeOrder,
  encodePayload,
  revokeAgreement,
  requestFor,
  rupees,
  sendChangeOrder,
  setMeta,
  setRates,
  sha256Hex,
  signReply,
  validateSignReply,
  validateSignRequest,
  type Brief,
  type SignRequest,
} from '../src/engine';
import { MAX_ENCODED } from '../src/engine/links';
import { BAKERY, CLEAR_WEBSITE } from './fixtures';

const roundTrip = async <T>(x: T): Promise<unknown> => decodePayload(await encodePayload(x));

describe('fingerprint (SHA-256)', () => {
  it('matches the standard test vectors and Node crypto', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    for (const s of ['a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'a'.repeat(1000), 'बेकरी वेबसाइट ₹25k ✓', CLEAR_WEBSITE]) {
      expect(sha256Hex(s)).toBe(createHash('sha256').update(s, 'utf8').digest('hex'));
    }
  });
  it('rupees use Indian digit grouping', () => {
    expect(rupees(999)).toBe('₹999');
    expect(rupees(25500)).toBe('₹25,500');
    expect(rupees(125000)).toBe('₹1,25,000');
    expect(rupees(12345678)).toBe('₹1,23,45,678');
  });
});

describe('agreement text', () => {
  it('is deterministic and lists deliverables with receipts, terms, price, exclusions and open decisions', () => {
    const b = analyze({ text: BAKERY });
    const t = agreementText(b);
    expect(agreementText(b)).toBe(t);
    expect(t).toMatch(/^AGREEMENT: Bakery website/);
    expect(t).toContain('WHAT WILL BE DELIVERED');
    expect(t).toContain('"online ordering"');
    expect(t).toContain('Estimate ₹18,000 – ₹70,200');
    expect(t).toContain('NOT INCLUDED UNLESS AGREED');
    expect(t).toContain('STILL TO DECIDE (not part of this agreement)');
  });
  it('a fixed price replaces the estimate', () => {
    expect(agreementText(analyze({ text: CLEAR_WEBSITE }), { price: 26000 })).toContain('₹26,000 fixed');
  });
  it('personal details are masked by default', () => {
    const b = analyze({ text: CLEAR_WEBSITE + ' Call me on 98765 43210.' });
    expect(agreementText(b)).not.toContain('98765 43210');
  });
});

async function signed(b0: Brief, name = 'Ravi'): Promise<{ brief: Brief; req: SignRequest }> {
  const { brief, request } = createSignoff(b0, { price: 26000 });
  const req = validateSignRequest(await roundTrip(request));
  const reply = validateSignReply(await roundTrip(signReply(req, 'approve', name)));
  return { brief: applySignReply(brief, reply), req };
}

describe('sign-off flow', () => {
  it('client signs the exact text; the brief becomes AGREED with name, time and fingerprint', async () => {
    const b0 = analyze({ text: CLEAR_WEBSITE });
    const { brief, req } = await signed(b0);
    const a = brief.agreements![0];
    expect(a.hash).toBe(sha256Hex(a.text));
    expect(req.h).toBe(a.hash);
    expect(a.signed?.name).toBe('Ravi');
    expect(brief.readiness.label).toBe('AGREED');
    expect(brief.trace.some((t) => /Ravi signed agreement 1 \(fingerprint [0-9a-f]{12}\)/.test(t.text))).toBe(true);
  });
  it('the request link stays well under the size limit', async () => {
    const { request } = createSignoff(analyze({ text: BAKERY }));
    expect((await encodePayload(request)).length).toBeLessThan(MAX_ENCODED / 2);
  });
  it('a link whose text was edited after sending cannot be opened for signing', async () => {
    const { request } = createSignoff(analyze({ text: BAKERY }));
    const tampered = { ...request, d: request.d.replace('Estimate', 'Fixed price ₹1') };
    expect(() => validateSignRequest(tampered)).toThrow(/changed after it was sent/);
  });
  it('replies are refused when forged, for another text, withdrawn, expired, for another brief or repeated', async () => {
    const b0 = analyze({ text: CLEAR_WEBSITE });
    const { brief, request } = createSignoff(b0);
    const ok = signReply(request, 'approve', 'Ravi');
    expect(checkSignReply(brief, ok).ok).toBe(true);
    expect(checkSignReply(brief, { ...ok, n: 'x'.repeat(22) })).toMatchObject({ ok: false, reason: expect.stringMatching(/one-time code/) });
    expect(checkSignReply(brief, { ...ok, h: 'a'.repeat(64) })).toMatchObject({ ok: false, reason: expect.stringMatching(/different text/) });
    expect(checkSignReply(brief, { ...ok, b: 'other' })).toMatchObject({ ok: false });
    expect(checkSignReply(brief, ok, Date.now() + 15 * 864e5)).toMatchObject({ ok: false, reason: expect.stringMatching(/expired/) });
    expect(checkSignReply(revokeAgreement(brief, 1), ok)).toMatchObject({ ok: false, reason: expect.stringMatching(/withdrew/) });
    const done = applySignReply(brief, ok);
    expect(checkSignReply(done, ok)).toMatchObject({ ok: false, reason: expect.stringMatching(/already recorded/) });
  });
  it('signing needs a name; asking for changes records the note and keeps the brief open', () => {
    const { brief, request } = createSignoff(analyze({ text: CLEAR_WEBSITE }));
    expect(() => signReply(request, 'approve', '  ')).toThrow(/name/);
    const after = applySignReply(brief, signReply(request, 'changes', 'Ravi', 'Please make it 6 pages'));
    expect(after.agreements![0].declined?.note).toBe('Please make it 6 pages');
    expect(after.readiness.label).not.toBe('AGREED');
  });
  it('sending a new version withdraws the previous unanswered one', () => {
    const b1 = createSignoff(analyze({ text: CLEAR_WEBSITE })).brief;
    const b2 = createSignoff(b1).brief;
    expect(b2.agreements!.map((a) => Boolean(a.revoked))).toEqual([true, false]);
  });
  it('edits after signing show as changes since the signed version', async () => {
    const { brief } = await signed(analyze({ text: CLEAR_WEBSITE }));
    expect(changesSinceSigned(brief)).toMatchObject({ added: [], removed: [] });
    const edited = addItem(brief, 'features', 'Newsletter sign-up', 'confirmed');
    const diff = changesSinceSigned(edited);
    expect(diff.added.some((l) => /Newsletter/.test(l))).toBe(true);
  });
});

describe('change orders', () => {
  async function withChange(message: string) {
    const { brief } = await signed(analyze({ text: CLEAR_WEBSITE }));
    let b = checkChange(brief, message);
    b = draftChangeOrder(b, b.changeChecks[0].id);
    return b;
  }

  it('new requests are priced from your rates and the order names the signed agreement', async () => {
    const b = await withChange('Can you also add 2 more pages and an online store? Small change only.');
    const co = b.changeOrders![0];
    expect(co.basedOn).toBe(1);
    const pages = co.lines.find((l) => l.slot === 'pages');
    const shop = co.lines.find((l) => l.key === 'shop');
    expect(pages?.amount).toBe(4000);
    expect(shop?.amount).toBe(12000);
    expect(co.lines.every((l) => l.priced === 'rates')).toBe(true);
  });

  it('client approval adds the work with its receipt and raises the quote by exactly the order total', async () => {
    let b = await withChange('Can you also add an online store? Small change only.');
    const before = buildQuote(b).total;
    const co = b.changeOrders![0];
    const sent = sendChangeOrder(b, co.id);
    expect(sent.request.d).toMatch(/^CHANGE ORDER 1: /);
    expect(sent.request.d).toContain('TOTAL ADDED: ₹12,000');
    expect(sent.request.d).toContain('New total price: ₹38,000');
    const req = validateSignRequest(await roundTrip(sent.request));
    b = applySignReply(sent.brief, signReply(req, 'approve', 'Ravi'));
    expect(b.changeOrders![0].status).toBe('approved');
    const item = b.items.find((i) => i.changeOrder)!;
    expect(item.label).toMatch(/store/i);
    expect(b.deliverables.some((d) => /change order 1/.test(d.receipt ?? ''))).toBe(true);
    const after = buildQuote(b).total;
    expect(after[0] - before[0]).toBe(12000);
    expect(after[1] - before[1]).toBe(12000);
    // The approved order is covered by its own signature, so it is not "changed since signed".
    expect(changesSinceSigned(b).added).toEqual([]);
    // ₹25,500 + ₹12,000 = ₹37,500 is still within the client's "₹40,000 fixed".
    expect(buildQuote(b).budget).toMatchObject({ lo: 40000, hi: 40000 });
    expect(buildQuote(b).fit).toBe('fits');
  });

  it('a fixed budget in the message is read as exact, so an approved order can push the quote over it', async () => {
    let b = await withChange('Can you also add 2 more pages and an online store?');
    const sent = sendChangeOrder(b, b.changeOrders![0].id);
    b = applySignReply(sent.brief, signReply(sent.request, 'approve', 'Ravi'));
    expect(buildQuote(b).total[0]).toBe(41500);
    expect(buildQuote(b).fit).toBe('over');
  });

  it('you can change amounts before sending; a declined order can be edited and sent again', async () => {
    let b = await withChange('Can you also add an online store?');
    const co = b.changeOrders![0];
    b = editChangeOrder(b, co.id, [{ label: co.lines[0].label, amount: 15000 }]);
    expect(b.changeOrders![0].lines[0]).toMatchObject({ amount: 15000, priced: 'you' });
    const sent = sendChangeOrder(b, co.id);
    b = applySignReply(sent.brief, signReply(sent.request, 'changes', 'Ravi', 'Too much'));
    expect(b.changeOrders![0].status).toBe('declined');
    b = editChangeOrder(b, co.id, [{ label: co.lines[0].label, amount: 10000 }]);
    expect(b.changeOrders![0].status).toBe('draft');
  });

  it('withdrawing a sent change order returns it to draft', async () => {
    const b = await withChange('Can you also add an online store?');
    const sent = sendChangeOrder(b, b.changeOrders![0].id);
    const n = sent.brief.agreements!.length;
    expect(revokeAgreement(sent.brief, n).changeOrders![0].status).toBe('draft');
  });
});

describe('extra days per change order', () => {
  async function withChange(message: string, rates?: Record<string, number>) {
    let { brief } = await signed(analyze({ text: CLEAR_WEBSITE }));
    if (rates) brief = setRates(brief, rates);
    let b = checkChange(brief, message);
    b = draftChangeOrder(b, b.changeChecks[0].id);
    return b;
  }

  it('each line takes its work divided by your day rate, in half days rounded up', async () => {
    const b = await withChange('Can you also add 2 more pages and an online store?');
    const co = b.changeOrders![0];
    // Sample website day rate ₹4,000: 2 pages = ₹4,000 → 1 day; store ₹12,000 → 3 days.
    expect(co.lines.find((l) => l.slot === 'pages')).toMatchObject({ days: 1, daysBy: 'rates' });
    expect(co.lines.find((l) => l.key === 'shop')).toMatchObject({ days: 3, daysBy: 'rates' });
    expect(changeOrderDays(co)).toBe(4);
    const text = changeOrderText(b, co);
    expect(text).toContain('₹12,000 · about 3 working days');
    expect(text).toContain('EXTRA TIME: about 4 working days. The delivery date moves by the same.');
  });

  it('uses your own day rate', async () => {
    const b = await withChange('Can you also add an online store?', { day: 8000 });
    expect(b.changeOrders![0].lines[0]).toMatchObject({ amount: 12000, days: 1.5 });
  });

  it('a changed amount keeps its days in step unless you set the days yourself', async () => {
    let b = await withChange('Can you also add an online store?');
    const co = b.changeOrders![0];
    b = editChangeOrder(b, co.id, [{ label: co.lines[0].label, amount: 8000 }]);
    expect(b.changeOrders![0].lines[0]).toMatchObject({ amount: 8000, days: 2, daysBy: 'rates' });
    b = editChangeOrder(b, co.id, [{ label: co.lines[0].label, amount: 8000, days: 5 }]);
    expect(b.changeOrders![0].lines[0]).toMatchObject({ days: 5, daysBy: 'you' });
    b = editChangeOrder(b, co.id, [{ label: co.lines[0].label, amount: 20000 }]);
    expect(b.changeOrders![0].lines[0]).toMatchObject({ amount: 20000, days: 5, daysBy: 'you' });
  });

  it('approved days are part of the signed text and of the agreement afterwards', async () => {
    let b = await withChange('Can you also add an online store?');
    const sent = sendChangeOrder(b, b.changeOrders![0].id);
    expect(sent.request.d).toContain('EXTRA TIME: about 3 working days');
    b = applySignReply(sent.brief, signReply(sent.request, 'approve', 'Ravi'));
    expect(agreementText(b)).toContain('Includes change order 1: ₹12,000 and about 3 working days more');
  });

  it('a change order saved before this feature keeps its text (no days line)', async () => {
    const b = await withChange('Can you also add an online store?');
    const co = b.changeOrders![0];
    const old = { ...co, lines: co.lines.map(({ days: _d, daysBy: _b, ...l }) => l) };
    expect(changeOrderDays(old)).toBeUndefined();
    expect(changeOrderText(b, old)).not.toContain('EXTRA TIME');
    expect(changeOrderText(b, old)).not.toContain('working day');
  });
});

describe('the title the client sees', () => {
  it('a link sent again after a rename keeps the title of the text that was sent', async () => {
    const { brief } = createSignoff(analyze({ text: CLEAR_WEBSITE }), { price: 25500 });
    const renamed = setMeta(brief, { title: 'Smile Care website' });
    const req = requestFor(renamed, 1)!;
    expect(req.d.split('\n')[0]).toBe('AGREEMENT: Dental clinic website');
    expect(req.t).toBe('Dental clinic website');
    expect(validateSignRequest(await roundTrip(req)).t).toBe('Dental clinic website');
  });
  it('change orders and delivery requests too', async () => {
    let { brief } = await signed(analyze({ text: CLEAR_WEBSITE }));
    brief = checkChange(brief, 'Can you also add an online store?');
    brief = draftChangeOrder(brief, brief.changeChecks[0].id);
    const sent = sendChangeOrder(brief, brief.changeOrders![0].id);
    const renamed = setMeta(sent.brief, { title: 'Smile Care website' });
    expect(requestFor(renamed, sent.request.a)!.t).toBe('Dental clinic website');
    // A new request after the rename carries the new title in its text and its heading.
    const fresh = createSignoff(renamed, {});
    expect(fresh.request.t).toBe('Smile Care website');
    expect(fresh.request.d.split('\n')[0]).toBe('AGREEMENT: Smile Care website');
  });
});
