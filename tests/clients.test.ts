// Client memory (docs/CLIENTS.md): earlier briefs for the same client, remembered terms with receipts,
// payment history, and proposals the client confirms by signing.
import { describe, expect, it } from 'vitest';
import {
  addItem,
  agreementText,
  analyze,
  applyAnswers,
  applyClientMemory,
  applySignReply,
  clientKey,
  clientProfile,
  createInvoice,
  createSignoff,
  markPaid,
  paymentSummary,
  signReply,
  usableTerms,
  type Brief,
} from '../src/engine';
import { BAKERY, CLEAR_WEBSITE } from './fixtures';

const D = (s: string) => new Date(s);

function signedFor(name: string): Brief {
  const { brief, request } = createSignoff(analyze({ text: CLEAR_WEBSITE, clientName: name }), { price: 25500 }, D('2026-11-01T10:00:00Z'));
  return applySignReply(brief, signReply(request, 'approve', name, '', Date.parse('2026-11-01T11:00:00Z')), D('2026-11-01T11:00:00Z'));
}

describe('clientKey', () => {
  it('matches the same person across honorifics, case, spacing and "ji"', () => {
    expect(clientKey('Dr. Meera Rao')).toBe('meera rao');
    expect(clientKey('  meera   RAO ji')).toBe('meera rao');
    expect(clientKey('Mrs Meera Rao')).toBe('meera rao');
    expect(clientKey('Al')).toBe('');
    expect(clientKey(undefined)).toBe('');
  });
});

describe('clientProfile', () => {
  it('is empty for an unnamed client or a first project', () => {
    const first = analyze({ text: BAKERY, clientName: 'Meera Rao' });
    expect(clientProfile([first], first)).toBeNull();
    const unnamed = analyze({ text: BAKERY });
    expect(clientProfile([signedFor('Meera Rao'), unnamed], unnamed)).toBeNull();
  });

  it('remembers what the client confirmed before, each with its receipt, and ignores other clients', () => {
    const earlier = signedFor('Dr. Meera Rao');
    const other = analyze({ text: CLEAR_WEBSITE, clientName: 'Someone Else' });
    const now = analyze({ text: BAKERY, clientName: 'Meera Rao' });
    const p = clientProfile([earlier, other, now], now)!;
    expect(p.name).toBe('Dr. Meera Rao');
    expect(p.projects.map((x) => x.id)).toEqual([earlier.id]);
    expect(p.projects[0]).toMatchObject({ signed: true, price: 25500 });
    const pay = p.terms.find((t) => t.slot === 'paymentTerms')!;
    expect(pay.label).toMatch(/^Payment terms: /);
    expect(pay.receipt).toMatch(/^their words “50% advance” in “Dental clinic website”/);
    expect(p.terms.find((t) => t.slot === 'revisions')?.receipt).toMatch(/2 rounds of changes included/);
    // Project facts are not carried to the next project.
    expect(p.terms.find((t) => t.slot === 'domain')).toBeUndefined();
  });

  it('does not remember a proposal the client never confirmed', () => {
    const earlier = addItem(analyze({ text: BAKERY, clientName: 'Meera Rao' }), 'paymentTerms', 'Payment terms: full payment on delivery', 'assumption');
    const now = analyze({ text: BAKERY, clientName: 'Meera Rao' });
    expect(clientProfile([earlier, now], now)!.terms.find((t) => t.slot === 'paymentTerms')).toBeUndefined();
  });
});

describe('remembered terms as proposals', () => {
  it('adds open decisions as proposals the client confirms by signing, once', () => {
    const earlier = signedFor('Meera Rao');
    const now = analyze({ text: BAKERY, clientName: 'Meera Rao' });
    const p = clientProfile([earlier, now], now)!;
    const usable = usableTerms(p, now);
    expect(usable.map((t) => t.slot)).toContain('paymentTerms');
    expect(usable.map((t) => t.slot)).toContain('revisions');
    const after = applyClientMemory(now, usable, D('2026-12-09T10:00:00Z'));
    const item = after.items.find((i) => i.slot === 'paymentTerms' && i.memory)!;
    expect(item).toMatchObject({ status: 'assumption', memory: { briefId: earlier.id, title: 'Dental clinic website' } });
    expect(after.slots.find((s) => s.id === 'paymentTerms')?.status).toBe('assumed');
    // The earlier project's title stays out of the client's text (two clients can share a name).
    expect(agreementText(after)).toContain(`${item.label} (as on our earlier project; agreed when you sign)`);
    expect(agreementText(after)).not.toContain('Dental clinic website');
    expect(usableTerms(p, after).some((t) => t.slot === 'paymentTerms')).toBe(false);
    expect(applyClientMemory(after, usable).items.filter((i) => i.memory)).toHaveLength(after.items.filter((i) => i.memory).length);
    expect(after.trace[after.trace.length - 1].text).toMatch(/^Client memory: proposed payment terms/);
  });

  it('the agent asks "same as last time?" in one tap, and the answer replaces the proposal', () => {
    const earlier = signedFor('Meera Rao');
    const now = analyze({ text: BAKERY, clientName: 'Meera Rao' });
    const after = applyClientMemory(now, usableTerms(clientProfile([earlier, now], now)!, now));
    const q = after.questions.find((x) => x.slot === 'paymentTerms')!;
    expect(q).toMatchObject({ kind: 'confirm', text: 'Last time we agreed "50% advance". Same for this project?' });
    expect(q.options[0]).toBe('Yes — 50% advance');
    const answered = applyAnswers(after, [{ questionId: q.id, value: 'Yes — 50% advance' }], 'you');
    const items = answered.items.filter((i) => i.slot === 'paymentTerms');
    expect(items.map((i) => [i.status, i.label, Boolean(i.memory)])).toEqual([['confirmed', 'Payment terms: 50% advance', false]]);
  });

  it('never overrides what the new message already settles', () => {
    const earlier = signedFor('Meera Rao');
    const now = analyze({ text: CLEAR_WEBSITE, clientName: 'Meera Rao' });
    expect(usableTerms(clientProfile([earlier, now], now)!, now).map((t) => t.slot)).not.toContain('paymentTerms');
  });
});

describe('payment history', () => {
  it('counts on-time and late payments and lists overdue invoices', () => {
    const payee = { name: 'Test Studio', upi: 'demo@example' };
    let a = createInvoice(signedFor('Meera Rao'), payee, { number: 'INV-1', dueDays: 15 }, D('2026-11-02T10:00:00Z'));
    a = markPaid(a, a.invoices![0].id, { amount: 25500 }, new Date(Date.parse(a.invoices![0].dueAt) + 3 * 864e5));
    const b = createInvoice(signedFor('Meera Rao'), payee, { number: 'INV-2', dueDays: 15 }, D('2026-11-20T10:00:00Z'));
    const now = analyze({ text: BAKERY, clientName: 'Meera Rao' });
    const p = clientProfile([a, b, now], now, D('2026-12-09T10:00:00Z'))!;
    expect(p.payments).toMatchObject({ invoices: 2, paid: 1, onTime: 0, lateDaysAvg: 3 });
    expect(p.payments.overdue).toEqual([{ number: 'INV-2', due: 25500, daysLate: expect.any(Number), briefTitle: 'Dental clinic website' }]);
    expect(paymentSummary(p.payments)).toMatch(/^Paid 1 of 2, on average 3 days after the due date; INV-2 \(₹25,500\) is \d+ days overdue\.$/);
  });
});
