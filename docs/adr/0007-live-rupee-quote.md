# ADR-0007: Live Rupee Quote — price the brief with the freelancer's rates and value questions in rupees

- Status: accepted (2026-12-08)
- Amends: ADR-0006 (question value)

## Context

A brief tells the freelancer what is unclear, but not what that uncertainty costs. Freelancers
lose money in the gap between a vague request and a fixed price. The agent ranked questions by
abstract impact; the freelancer cares about rupees.

## Decision

1. A price book per project type maps each decision's answer options to rate lines, a rush share or
   monthly lines; the freelancer's own rates override the sample rates.
2. The quote is a range: settled decisions are exact (with receipts), open ones contribute their
   min..max over answer options. The quote is private until the freelancer copies the quote message.
3. A question's rupee value is the expected narrowing of the quote range (EVPI in rupees); it is added
   to the agent's score (`2 × log2(1 + value/₹1000)`) and shown on the card.
4. A re-ask of a skipped decision is discounted (× 0.5) so new questions come first.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Ask an LLM for a price estimate | Not traceable to receipts or the freelancer's rates; varies run to run |
| One point estimate | Hides the uncertainty the questions are meant to remove |
| Rupee value replaces the v2 score | Drops non-price risks (legal, scope); the threshold must still use importance |
| Show prices to the client automatically | The freelancer decides when and what to quote |

## Consequences

- AgentBench: quote range left after round 1 falls from 53.4% to 48.9% (dev) and 43.7% to 28.0%
  (held-out) with unchanged correctness, wrong decisions and quote-readiness (docs/QUOTE.md §3).
- Round 3's Scope Guard v2 can price change orders from the same rate card.
- Sample rates must be replaced by the freelancer's own to be meaningful; the UI says so.
