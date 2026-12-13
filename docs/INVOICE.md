# Delivery to payment: acceptance, invoice with UPI, MSMED Act terms, evidence pack

**What it does.** The freelancer ticks what was delivered and asks the client to accept delivery
(same one-tap, fingerprinted link as sign-off). From the day of acceptance, payment terms run. The
invoice bills exactly what the client approved: the signed price plus approved change orders, minus
the advance already received, with optional GST. The client opens the invoice link and pays with one
tap in their UPI app, or by scanning the QR code. If the freelancer is registered on Udyam, the invoice
states the MSMED Act payment terms and, once the due date passes, the app estimates the interest owed
and drafts reminders. If payment still does not come, an evidence pack collects every approved text
with its fingerprint, the invoice and the reminders, ready for the MSME Samadhaan portal or a lawyer.

Demo (signed dental-clinic brief + change order 1): 5 items delivered → client accepts → invoice
INV-2026-001: ₹25,500 + ₹16,000 − ₹12,750 advance = **₹28,750**, due 15 days from acceptance, MSMED terms printed;
the client page shows "Pay ₹28,750 with UPI" and a QR code.

## 1. Invoice rules

| Rule | Source |
| --- | --- |
| Amount = signed fixed price (or the exact quote) + approved change orders; a price range needs the freelancer to enter the amount | sign-off records (docs/SIGNOFF.md) |
| Due date counts from delivery acceptance when the client accepted in the app, otherwise from the invoice date | MSMED Act s.15 counts from acceptance |
| Udyam-registered: payment days are capped at 45; the invoice states Sections 15 and 16 | MSMED Act, 2006, s.15–16 |
| Late interest (estimate) = amount × ((1 + 3b/12)^months × (1 + 3b/12 × rest/30) − 1), b = RBI Bank Rate entered by the freelancer | s.16: compound interest, monthly rests, three times the bank rate |
| GST added only when a GSTIN and rate are given | freelancer's own registration |

The app does not guess the RBI Bank Rate: the freelancer enters it (rbi.org.in); without it, days late
are shown but no interest figure. This is an estimate, not legal advice; the UI says to check with a CA.

## 2. Payment link and its checks

The client page is opened from a URL-fragment link (no server). It shows the exact invoice text and
checks that:
- the text's SHA-256 fingerprint equals the one in the link (edited links are refused);
- the amount and the UPI ID used for the payment button are the ones printed in that text.

The button is the standard UPI deep link (`upi://pay?pa=…&pn=…&am=…&cu=INR&tn=<invoice number>`),
which opens the client's UPI app with the amount filled in; the QR code holds the same link. Money goes
directly from the client's UPI app to the freelancer; BriefReady never handles money. The page tells
the client to check that their UPI app shows the payee's name before paying.

**"I've paid".** When the answer relay is on, the invoice page also has **I've paid**. The client may add
the UPI reference number; the note is sealed and sent like an answer, and appears under **Replies
arrived**. It names the invoice by number and fingerprint. It is the client's word, not proof: nothing
changes until the freelancer checks their bank or UPI app and presses **It's in my account: mark paid**.
A note for another brief, an older version of the invoice or an invoice already paid is not shown.

## 3. Limits

- Anyone can craft a payment link with their own UPI ID, as with any UPI request; the fingerprint only
  proves the link matches the invoice text it carries. The payee-name check in the UPI app is the
  client's protection. (docs/SECURITY.md T16)
- "Mark as paid" is the freelancer's record; the app does not see bank or UPI confirmations.
- Section 43B(h) of the Income Tax Act (business buyers deduct payments to micro and small
  enterprises only when paid within the MSMED period) is not printed on the invoice; it depends on the
  buyer's situation.

## 4. Code map

`src/engine/invoice.ts` (profile checks, billable lines, invoice, UPI link, late status, reminders,
evidence pack, client link validation), `signoff.ts` (`requestDelivery`, delivery acceptance),
`src/ui/components/PaymentPanel.tsx`, `src/ui/pages/InvoicePage.tsx` (lazy-loaded with the QR encoder),
`src/ui/components/Qr.tsx` (`qrcode-generator`, drawn as SVG rectangles), `src/storage/store.ts`
(`loadPayee`, `savePayee`, `nextInvoiceNumber`); tests in `tests/invoice.test.ts`.
