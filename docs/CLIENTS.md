# Client memory

**What it does.** When a new brief names a client you have worked with before, the **Review** tab
shows a "Returning client" card. It is worked out from your earlier briefs for that client:
- **the earlier projects**: when, whether signed and at what price, how much was billed and paid;
- **what they agreed before** on decisions about the client rather than the project, each with its receipt (for example "their words “50% advance” in “Dental clinic website”, 2026-12-09"):
  - payment terms
  - rounds of changes
  - who writes the text and supplies photos
  - brand
  - updates after launch
  - file formats
- **how they paid**: on time, or on average N days after the due date, and any invoice still overdue (with a nudge to ask for a larger advance);
- **change orders they approved before**.

**Propose** (or **Propose all**) adds a remembered term to the new brief as a *proposal*, never as a fact:
- **In the brief:** the item's receipt says "remembered: their words … in …".
- **In the agreement:** it reads "(as on our earlier project; agreed when you sign)".
- **In the questions:** the Clarify Agent turns it into a one-tap question: "Last time we agreed "50% advance". Same for this project?". The answer replaces the proposal.

On the New brief page (Add details), typing a client name you have used before shows "Returning client: N earlier
briefs". A WhatsApp chat export sets the client's name automatically.

## Rules

| Rule | Why |
| --- | --- |
| Matching is by client name, ignoring case, spacing, honorifics (Dr., Mr., Ms., Shri, Smt…) and a trailing "ji" | Briefs have no other client identifier; the card lists the earlier projects so you can see whether it is the same person |
| Only what the client confirmed is remembered: their words, their answer, or a proposal they signed | The receipt rule: nothing becomes a fact without the client's words |
| Project facts are not carried: website address, pages, deadline, budget, features | They belong to one project; a new project needs its own answers |
| Remembered terms are proposals; you choose which to propose; the client confirms by signing or by answering | Clients change their minds; the memory saves questions, it does not decide |
| The latest earlier brief wins for each decision | People's terms change over time |
| The agreement text says "as on our earlier project" without naming it | Two clients can share a name; the text goes to the client |

## Storage and privacy

Nothing new is stored. The memory is worked out from the briefs already saved in this browser.
Deleting a brief removes it from the memory, and "Wipe all" forgets every client. Nothing about the
client is sent anywhere.

## Limits

- **Same-name clients:** two clients with the same name are treated as one. Check the earlier projects on the card before proposing.
- **One browser only:** briefs on another device are not included, until sync exists (Round 3, the encrypted relay).
- **Payments:** payment history counts only invoices made in BriefReady. "Paid" is your own record.

## Code map

- `src/engine/clients.ts`: `clientKey`, `clientProfile`, `usableTerms`, `applyClientMemory`, `paymentSummary`.
- The "same for this project?" question: `src/engine/agentV2.ts`.
- `src/ui/components/ClientMemory.tsx`: the card.
- Tests: `tests/clients.test.ts`.
