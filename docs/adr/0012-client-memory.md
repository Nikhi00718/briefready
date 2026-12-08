# ADR-0012: Client memory worked out from earlier briefs, offered as proposals

- Status: accepted (2026-12-09)

## Context

Freelancers work with the same clients again. Today each new brief starts from zero, so the agent
asks again about payment terms, rounds of changes and who supplies content. These are answers the
client already gave, with receipts, in an earlier brief. The freelancer also forgets how a client
paid last time.

## Decision

1. **Work it out; don't store it.** `clientProfile(briefs, brief)` reads the briefs in this browser with the same client (name match ignoring case, spacing, honorifics and "ji"). There is no client database: deleting briefs or wiping forgets the client.
2. **Carry only client-level decisions:**
   - payment terms
   - rounds of changes
   - who writes the text (and supplies photos)
   - brand
   - updates after launch
   - file formats

   Carry them only when the client confirmed them (their words, an answer, or a signed proposal), and take the latest. Project facts (address, pages, deadline, budget, features) are never carried.
3. **Proposals, not facts.** A remembered term becomes an `assumption` item with a `memory` receipt. The agreement says "as on our earlier project; agreed when you sign". Agent v2 asks "Last time we agreed X. Same for this project?" in one tap, and the answer replaces the proposal.
4. **Show how they paid.** Payment history and approved change orders are shown to the freelancer only.

## Alternatives considered

| Option | Why not |
| --- | --- |
| A stored client database (contacts, notes) | More personal data to keep and secure; drifts from the briefs it summarises; the briefs already hold everything with receipts |
| Fill remembered terms in as confirmed | Breaks "no receipt, no fact": the client never said it for this project |
| Match by phone or email | Privacy Shield masks them and briefs do not store them as fields; asking for them adds friction |
| Name the earlier project in the client's text | Two clients can share a name; another client's project title could leak |

## Consequences

- **What it gives.** A returning client gets fewer questions, each a one-tap confirmation with the old answer shown.
- **Same-name clients.** Two of them are merged; the card shows the earlier projects so the freelancer can tell, and nothing is proposed without their click.
- **Device limit.** The memory covers this browser only, until the Round 3 relay adds sync.
