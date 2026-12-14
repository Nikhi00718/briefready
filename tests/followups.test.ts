// Waiting-on board and gentle follow-ups (docs/FOLLOWUPS.md).
import { describe, expect, it } from 'vitest';
import {
  analyze,
  applySignReply,
  checkChange,
  createInvoice,
  createSignoff,
  currentRoundPayload,
  draftChangeOrder,
  markPaid,
  nudgeMessage,
  recordNudge,
  requestDelivery,
  sendChangeOrder,
  setDeliverable,
  shareRound,
  signReply,
  waitingBoard,
  waitingOn,
  type Brief,
  type PayeeProfile,
} from '../src/engine';
import { BAKERY, CLEAR_WEBSITE } from './fixtures';

const T0 = Date.parse('2026-12-01T10:00:00Z');
const day = (n: number) => new Date(T0 + n * 864e5);
const LINK = 'https://example.test/#/x';
const PAYEE: PayeeProfile = { name: 'Test Studio', upi: 'teststudio@okaxis' };

function shared(): Brief {
  return shareRound(analyze({ text: BAKERY, clientName: 'Priya Sharma' }), '', day(0)).brief;
}

function signed(): Brief {
  const { brief, request } = createSignoff(analyze({ text: CLEAR_WEBSITE }), { price: 25500 }, day(0));
  return applySignReply(brief, signReply(request, 'approve', 'Dr. Meera', '', day(0).getTime()), day(0));
}

describe('answers to a round', () => {
  it('waits two quiet days, then offers one reminder with the same link', () => {
    const b = shared();
    const [item] = waitingOn(b, day(1));
    expect(item).toMatchObject({ kind: 'answers', days: 1, nudge: { state: 'wait' } });
    expect(item.label).toMatch(/^Answers to round 1 \(\d+ questions?\)$/);
    expect(item.since).toBe(day(0).toISOString());
    const ready = waitingOn(b, day(2))[0];
    expect(ready.nudge.state).toBe('ready');
    const msg = nudgeMessage(b, ready, LINK, day(2));
    expect(msg).toMatch(/^Hi Priya! Just checking in on the \d+ quick questions? about /);
    expect(msg).toContain(LINK);
    expect(msg).toContain('"Not sure" is a fine answer');
    const after = recordNudge(b, ready, day(2));
    expect(waitingOn(after, day(5))[0].nudge).toEqual({ state: 'sent', at: day(2).toISOString() });
    expect(after.trace[after.trace.length - 1].text).toMatch(/^Reminder sent by you: answers to round 1/);
    // One reminder per item: recording again changes nothing.
    expect(recordNudge(after, ready, day(3)).nudges).toHaveLength(1);
  });

  it('an expired link is not nudged: send a new one', () => {
    expect(waitingOn(shared(), day(15))[0].nudge.state).toBe('expired');
  });

  it('the reminder link is the live round: same round and one-time code', () => {
    const { brief, payload } = shareRound(analyze({ text: BAKERY }), '', day(0));
    expect(currentRoundPayload(brief)).toEqual(payload);
    expect(currentRoundPayload(analyze({ text: BAKERY }))).toBeUndefined();
  });
});

describe('sign-off, change orders and delivery', () => {
  it('a pending signature is reminded after three days and disappears once signed', () => {
    const { brief, request } = createSignoff(analyze({ text: CLEAR_WEBSITE }), {}, day(0));
    expect(waitingOn(brief, day(2))[0]).toMatchObject({ kind: 'signoff', label: 'Signature on agreement 1', nudge: { state: 'wait' } });
    const item = waitingOn(brief, day(3))[0];
    expect(item.nudge.state).toBe('ready');
    expect(nudgeMessage(brief, item, LINK)).toContain('ready for you to read and sign');
    const done = applySignReply(brief, signReply(request, 'approve', 'Dr. Meera', '', day(4).getTime()), day(4));
    expect(waitingOn(done, day(4))).toEqual([]);
  });

  it('a change order reminder states its price and extra days', () => {
    let b = checkChange(signed(), 'Can you also add an online store?');
    b = draftChangeOrder(b, b.changeChecks[0].id);
    b = sendChangeOrder(b, b.changeOrders![0].id, day(1)).brief;
    const item = waitingOn(b, day(3))[0];
    expect(item).toMatchObject({ kind: 'change', label: 'Approval of change order 1', nudge: { state: 'ready' } });
    expect(nudgeMessage(b, item, LINK)).toContain('Change order 1 for Dental clinic website (₹12,000, about 3 working days) is waiting for your OK');
  });

  it('a withdrawn request is no longer waiting', () => {
    let b = checkChange(signed(), 'Can you also add an online store?');
    b = draftChangeOrder(b, b.changeChecks[0].id);
    b = sendChangeOrder(b, b.changeOrders![0].id, day(1)).brief;
    const a = b.agreements![b.agreements!.length - 1];
    a.revoked = true;
    expect(waitingOn(b, day(3))).toEqual([]);
  });

  it('delivery acceptance is waited on like a signature', () => {
    let b = signed();
    for (const d of b.deliverables) b = setDeliverable(b, d.id, { done: true });
    b = requestDelivery(b, day(10)).brief;
    const item = waitingOn(b, day(13))[0];
    expect(item).toMatchObject({ kind: 'delivery', label: 'Acceptance of the delivery', nudge: { state: 'ready' } });
    expect(nudgeMessage(b, item, LINK)).toContain('is delivered. Could you check the list and accept it here?');
  });
});

describe('payment', () => {
  it('reminds from two days before the due date, at most once a week, until paid', () => {
    const b = createInvoice(signed(), PAYEE, { number: 'INV-2026-001', dueDays: 15 }, day(1));
    // Due day 16.
    expect(waitingOn(b, day(13))[0]).toMatchObject({ kind: 'payment', daysLate: 0, nudge: { state: 'wait' } });
    const item = waitingOn(b, day(14))[0];
    expect(item.nudge.state).toBe('ready');
    expect(nudgeMessage(b, item, LINK, day(14))).toContain('A gentle reminder that invoice INV-2026-001 for ₹25,500 is due on');
    const reminded = recordNudge(b, item, day(14));
    expect(reminded.invoices![0].reminders).toEqual([day(14).toISOString()]);
    expect(waitingOn(reminded, day(20))[0].nudge.state).toBe('sent');
    const late = waitingOn(reminded, day(21))[0];
    expect(late).toMatchObject({ daysLate: 5, nudge: { state: 'ready' } });
    expect(nudgeMessage(reminded, late, LINK, day(21))).toContain('is now 5 days late');
    const paid = markPaid(reminded, reminded.invoices![0].id, { amount: 25500, ref: 'UPI-123' }, day(22));
    expect(waitingOn(paid, day(22))).toEqual([]);
  });
});

describe('waiting board', () => {
  it('lists reminders that are due first, then the longest waits, across briefs', () => {
    const quiet = shareRound(analyze({ text: BAKERY }), '', day(9)).brief;
    const due = shared();
    const board = waitingBoard([quiet, due], day(10));
    expect(board.map((i) => [i.briefId, i.nudge.state])).toEqual([
      [due.id, 'ready'],
      [quiet.id, 'wait'],
    ]);
  });
});
