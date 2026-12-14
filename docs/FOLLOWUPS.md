# Waiting-on board and gentle follow-ups

**What it does.** The My briefs page lists everything your briefs are waiting for from clients:
- answers to a round of questions;
- a signature on the agreement;
- approval of a change order;
- acceptance of the delivery;
- payment of an invoice.

Each item shows how long it has waited. When a reminder is due, **Draft a reminder** writes a short,
polite message with the same link the client got the first time. You send it yourself (WhatsApp or
copy) and press **I sent it**. A brief with a reminder due, or a link that expired, shows the same
card above its tabs.

This is part (c) and the local half of part (d) of Round 3 improvement 2 (docs/ROUND3.md). Gmail
sending with passkey approval (a) and the encrypted answer relay (b) need a Google OAuth app and a
storage service; they are not built.

## Rules

| Waiting for | Reminder offered after | How many | Link in the reminder |
| --- | --- | --- | --- |
| Answers to a round | 2 quiet days | One per round | The live round's link (same round, same one-time code) |
| Signature on the agreement | 3 days | One per request | The same sign-off request |
| Change order approval | 2 days | One per request | The same change-order request |
| Delivery acceptance | 3 days | One per request | The same delivery request |
| Invoice payment | From 2 days before the due date | One a week, until paid | The same invoice link; after the due date the existing late-payment reminder (days late, MSMED interest) |

- **Expired link:** an item whose link has expired gets no reminder. The board says "Link expired: send a new one" and opens the brief.
- **Answered, signed or withdrawn:** these leave the board at once.
- **Invoices:** reminders are recorded on the invoice itself, as before (docs/INVOICE.md), so the evidence pack lists them.

## Wording

The messages are short and do not pressure:
- they repeat the link;
- they say what happens next ("Once I have your answers I can confirm the price and dates", "I'll start that work once you approve");
- they offer a way out ("'Not sure' is a fine answer", "you can ask from the same page").

The change-order reminder repeats the price and the extra working days. You can edit any reminder
before sending it.

## What it is not

- **It sends nothing.** Every reminder is a message you send from your own WhatsApp or email.
- **It is local only.** The board is built from the briefs in this browser; another device has its own (cross-device sync needs the relay, part (d)).
- **The day counts are approximate.** For a round they count from when you shared it; for sign-off, change orders and delivery from when the request was made; for payment from the invoice's due date.

## Code map

- `src/engine/followups.ts`: `waitingOn`, `waitingBoard`, `nudgeMessage`, `recordNudge`.
- `src/engine/agent.ts`: `currentRoundPayload`, the live round's link.
- `src/ui/components/WaitingBoard.tsx`: the board, on My briefs and above a brief's tabs.
- Tests: `tests/followups.test.ts`.
