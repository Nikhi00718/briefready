# ADR-0003: One-tap answer links carry their data in the URL fragment

- Status: accepted (2026-12-05)
- Supersedes: Round 1 plan item "Our server: encrypted answers kept for 14 days"

## Context

Clients must answer without an account. The Round 1 plan stored encrypted answers on our server for
14 days. Round 2 has no database and judges must be able to try the loop end to end.

## Decision

The question set is encoded into the fragment of a link (`/#/a/<payload>`); the client's answers are
encoded into a reply link (`/#/r/<payload>`) that the client sends back on WhatsApp or any chat. The
freelancer's browser validates the reply (brief id, round, nonce, expiry) and applies it.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Server database (Round 1 plan) | Needs storage, retention jobs and auth; more personal data held by us |
| Encrypt the payload with a key also in the fragment | Adds no protection, since the key travels with the data |
| Client answers by free text in chat | Loses the tap options and automatic application; still supported as a fallback |

## Consequences

- No personal data is stored on any server; hosting logs never contain the questions or answers
  (browsers do not send the fragment).
- The client must press "send" once to return the reply link — one extra step compared with a
  server, accepted for Round 2. Round 3 may add an optional relay.
- Links are long (about 1–2 KB); compression keeps them within chat-app limits.
- Revocation works on the freelancer's side (replies are refused); the question link itself stays
  readable by whoever holds it until it expires.
