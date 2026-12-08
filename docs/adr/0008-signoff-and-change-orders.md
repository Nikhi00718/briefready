# ADR-0008: Client sign-off by fingerprint, and change orders priced from the rate card

- Status: accepted (2026-12-08)
- Implements part of Round 3 improvement 1 (docs/ROUND3.md)

## Context

"Mark as agreed" was the freelancer's own click. Disputes start when the client says "I never agreed
to that" or calls new work a "small change". The freelancer needs the client's approval of an exact
text, and a fast, priced answer to new requests.

## Decision

1. The agreement is one deterministic text; its SHA-256 fingerprint is sent with it and must come back
   in the client's reply. A reply for any other text is refused.
2. Requests and replies travel in the URL fragment with a one-time code and expiry, like answer links.
3. Change orders are drafted from Scope Guard's new-work list, priced from the Live Rupee Quote's price
   book, editable, and approved the same way; approved work joins the brief and the quote.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Store agreements on a server | Personal data on our server; a database and auth for Round 3 judges; deferred to an optional append-only log |
| Public-key signatures in the browser | Keys need storage and recovery for clients who use the link once; the fingerprint already binds the text |
| Aadhaar eSign or a paid e-signature API | Cost, onboarding and KYC for a one-tap flow; can be added for high-value work |
| Re-sign the whole brief for every change | Slower; the client re-reads everything for one added page |

## Consequences

- Both sides hold the same evidence (fingerprint in the sent message); identity is not verified.
- Scope Guard now calls extra quantity new work (was a false "already included").
- Tests: `tests/signoff.test.ts` (fingerprint vectors, forged/edited/expired/withdrawn replies, change orders).
