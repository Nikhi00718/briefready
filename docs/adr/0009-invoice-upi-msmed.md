# ADR-0009: Invoice from approved records, paid by UPI deep link, with MSMED Act terms

- Status: accepted (2026-12-08)

## Context

Freelancers lose money after delivery: late payment and disputes over what was agreed. The brief
already holds signed agreements, change orders and delivery acceptance with fingerprints; the
missing step is billing and getting paid, in the way Indian clients pay (UPI).

## Decision

1. The invoice is built only from approved records (signed price, approved change orders) and the
   freelancer's advance; it is a fingerprinted text, like agreements.
2. Payment uses the standard `upi://pay` deep link and a QR code of the same link; no payment
   gateway, no money through our code.
3. With a Udyam number, the invoice states MSMED Act s.15–16 terms, caps payment days at 45, and the
   app estimates interest from the RBI Bank Rate the freelancer enters.
4. An evidence pack exports every approved text with its fingerprint, the invoice and reminders.
5. One new runtime dependency, `qrcode-generator` (MIT, no dependencies), lazy-loaded on the client
   invoice page only.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Payment gateway (Razorpay, Cashfree) | KYC, fees, a server and webhooks; the client already has a UPI app |
| Write our own QR encoder | Error-prone (Reed-Solomon, masking); a small, widely used library is safer |
| Hard-code the RBI Bank Rate | Changes over time; a wrong legal figure is worse than none |
| Print Section 43B(h) on every invoice | Applies only to some buyers; could mislead |

## Consequences

- From first message to paid invoice in one tool, each step with a receipt.
- Main bundle stays under 500 kB; the invoice page chunk is about 23 kB.
- Payment links can be imitated by anyone, as with any UPI request; the client checks the payee name.
