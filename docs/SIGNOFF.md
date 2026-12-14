# Client sign-off and change orders

**What it does.** When the brief is ready, the freelancer sends one exact text, the **agreement**:
what will be delivered (each line with the client's words), agreed terms, the price, what is not
included, and what is still to decide. The client opens the link (no sign-in), reads it, types their
name and signs, or asks for changes. Later, when the client asks for a "small change", Scope Guard
finds the new work, prices it from the freelancer's rates, and drafts a **change order** that the
client approves the same way. Approved work joins the brief with its receipt, and the quote rises by
exactly the order's total.

Demo (clear dental-clinic sample): sign at ₹25,500 fixed → client writes "can you also add 2 more
pages and an online store? Small change only." → change order 1: 2 pages ₹4,000 + online store
₹12,000 = ₹16,000 → client approves → quote ₹41,500, marked **over the client's "₹40,000 fixed"
budget**.

## 1. How a signature is recorded

| Step | Where | What is checked |
| --- | --- | --- |
| Freelancer sends | `createSignoff` / `sendChangeOrder` | Text built deterministically (`agreementText`, `changeOrderText`); SHA-256 fingerprint; 128-bit one-time code; 14-day expiry; an older unanswered request is withdrawn |
| Client opens | `validateSignRequest` | Size and schema limits (as answer links); **the fingerprint of the text shown must equal the fingerprint sent**, so a text edited in the link cannot be signed |
| Client decides | `signReply` | Name required to sign; a change request carries a note |
| Freelancer records | `checkSignReply`, `applySignReply` | Same brief, an agreement with that number, not withdrawn, matching one-time code, **matching fingerprint**, not expired, not already recorded |

Requests and replies live in the URL fragment (ADR-0003): no server stores them. The client's own
sent message contains the fingerprint, so both sides keep the same evidence.

The client's page is headed with the title printed in the text it shows ("AGREEMENT: …"), not the
brief's current title, so a link sent again after a rename still matches what the client reads.
Invoices do the same with their "For: …" line.

After signing, **changes since signed** compares the agreement text now with the signed text, line
by line; work added by an approved change order is not listed (its own signature covers it).

## 2. Change orders

`checkChange` (Scope Guard) now treats more of something already agreed ("2 more pages", "one extra
concept") as new work; before, "2 more pages" matched "5 pages" and was called included. Each new
request is priced from the price book (docs/QUOTE.md): by feature key ("online store" → ₹12,000), by
a number in the words ("2 more pages" → 2 × page), or the standard feature rate; requests the book
cannot read are marked "set the amount". The freelancer edits amounts before sending; a declined
order can be edited and sent again.

**Extra days.** Each line also carries the working days it adds: its work divided by the
freelancer's day rate (a rate in the Quote card, never billed), rounded up to half days; costs passed
on at cost and monthly work add none. With the sample website day rate of ₹4,000, "2 more pages"
(₹4,000) is 1 day and the online store (₹12,000) is 3 days, so the order says "EXTRA TIME: about 4
working days. The delivery date moves by the same." The freelancer can set any line's days; days they
set stay when they change the amount. After approval the agreement lists the order "and about 4
working days more" (ADR-0010).

## 3. What it is not (stated plainly)

- **Not a certified electronic signature** (for example Aadhaar eSign under the IT Act). It records
  who typed which name, approving which exact text (by fingerprint), and when. It does not prove
  identity: anyone holding the link could type a name.
- Records live in the freelancer's browser, like the rest of the brief; the client's sent message is
  their copy. A future server-side, append-only log would make the record independent of either device.
- The fingerprint makes accidental or in-link edits detectable; it does not stop a freelancer from
  editing their own stored data.

## 4. Code map

`src/engine/signoff.ts` (agreement text, requests, replies, checks, change orders),
`src/engine/sha256.ts` (FIPS 180-4, tested against Node's crypto), `scope.ts` (extra quantity is new
work), `pricing/quote.ts` (approved orders in the quote), `src/ui/pages/SignPage.tsx` (client),
`SignReplyPage.tsx` (freelancer), `src/ui/components/SignoffPanels.tsx`; tests in `tests/signoff.test.ts`.
Every version of the agreement text, and which one was signed, is in the History tab (docs/HISTORY.md).
