# ADR-0010: Extra days per change order from the day rate, and version history of the agreement text

- Status: accepted (2026-12-09)

## Context

Round 3 improvement 1 promised two things not yet built: Scope Guard v2 "estimates extra days" for
each change, and "the brief gains a version history and a diff view". Change orders already price new
work from the freelancer's rate card (ADR-0008); sign-off already fingerprints a deterministic
agreement text.

## Decision

1. **Extra days = work ÷ day rate.** Each price book gets one more rate, "Your day rate" (sample:
   ₹4,000 website, ₹5,000 app, ₹3,000 design, ₹4,000 custom), editable like the others and never
   billed. A change-order line's days are its one-time work (rates passed on at cost, monthly work and
   percentages excluded) divided by the day rate, rounded up to half days. The freelancer can set the
   days; days they set stay when the amount changes, otherwise days follow the amount.
2. The change order text states each line's days and "EXTRA TIME: about N working days. The delivery
   date moves by the same." so the client approves time and money together; the agreement text then
   lists the approved order "and about N working days more". Orders saved before this keep their text.
3. **Version history stores the agreement text**, not whole briefs, on every save that changes it,
   merging edits within 5 minutes; versions sent for sign-off are never merged or dropped; 20 per brief.
4. The diff is a plain LCS line diff in the engine; the UI folds unchanged lines.

## Alternatives considered

| Option | Why not |
| --- | --- |
| A separate "days" number for every rate | Twenty more numbers to fill in; price ÷ day rate is how freelancers already estimate, and any line can be overridden |
| Move a delivery date automatically | Deadlines are often words ("by 15 January", "2–4 weeks"); a wrong date in a signed text is worse than "the date moves by N working days" |
| Snapshot the whole brief JSON | 10–30× larger; localStorage is about 5 MB for the app; the client never saw most of it |
| A diff library | One more dependency for 30 lines of code that is easy to test |

## Consequences

- A "small change" now arrives at the client with its price and its time, approved together.
- "What changed since they signed?" is one click, with the signed version found by its fingerprint.
- Days are an estimate from the freelancer's own day rate, stated as "about".
