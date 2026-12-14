# ADR-0011: Waiting-on board and one gentle reminder per item, sent by the freelancer

- Status: accepted (2026-12-09)

## Context

Round 3 improvement 2 plans hands-free sending in four parts:
- (a) Gmail sending, with a passkey approving each email;
- (b) an encrypted relay that brings the client's answers back automatically;
- (c) one gentle reminder per round;
- (d) a shared "waiting-on" board.

(a) needs a Google OAuth app (verified for the Gmail send scope) and (b) a server-side store; both need
accounts and decisions that are Nikhil's. (c) and the local part of (d) need neither.

By now a brief can wait on the client in five ways: answers, a signature, a change-order approval,
delivery acceptance and payment. Each had its own place in the app, and nothing showed what had gone
quiet.

## Decision

1. **One board.** `waitingOn(brief)` lists every live request: a shared round, a sign-off, change-order and delivery requests, and unpaid invoices. `waitingBoard` puts all briefs on the home page, with due reminders first.
2. **One reminder per item.** It is offered after 2–3 quiet days (answers and change orders 2, signature and delivery 3). It is drafted with the same link and sent by the freelancer, and recorded as `brief.nudges` by a stable key.
3. **Invoices keep their own flow.** They follow the existing reminder record: from 2 days before the due date, at most weekly, using the late-payment wording after the due date.
4. **Expired links get no reminder.** The board says to send a new link instead.
5. **The app sends nothing.** Every reminder goes out through WhatsApp or copy, as every other message does (T12).

## Alternatives considered

| Option | Why not |
| --- | --- |
| Automatic reminders (scheduled email or WhatsApp) | Needs (a) or a WhatsApp Business account and a server; an unwanted reminder damages the client relationship, so a person should choose to send it |
| Several reminders with escalating tone | The plan says one per round; repeated chasing is what freelancers say makes clients go quiet |
| A new link in every reminder | A new round or one-time code would invalidate what the client may already have open; the same link keeps one source of truth |
| Build Gmail and the relay now | Needs accounts and OAuth verification only Nikhil can set up; deferred, not rejected |

## Consequences

- **What it gives.** Nothing the client owes you goes unnoticed, and each item has one ready-to-send, polite reminder.
- **Measuring part (c).** The plan's measure is answer rate per round and time to answers. Both can be computed from the trace, since reminders are logged.
- **Device limit.** The board covers this browser only, until the relay exists.
