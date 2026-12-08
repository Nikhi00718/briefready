# ADR-0006: Clarify Agent v2 — value of information, answer understanding, quote-ready stop

- Status: accepted (2026-12-08)
- Amends: ADR-0004 (question ranking)

## Context

The v1 agent ranked questions by impact × information gain and recorded every answer as a decision.
An audit against eight further papers (docs/research/07–14) and a new simulated-client benchmark
(AgentBench) showed: "Not sure" answers were recorded as settled decisions (12 of 12 dev personas'
delegations), contradictions with the message were silently accepted, unanswered questions came back
with identical wording, rounds always filled to five, and nothing distinguished "enough to quote"
from "everything settled".

## Decision

1. Rank by `impact × log2(k) × answerability × (1 + 0.5·open dependents) + lookahead − effort`
   (EVPI, UoT); ask only questions whose importance (impact × log2 k) is at least 3; repair questions
   (conflicts, vague-answer follow-ups) rank first.
2. Classify each answer as clear, delegated, vague or conflict before applying it; only clear answers
   become decisions.
3. Low-impact decisions with a freelancer standard term become marked assumptions confirmed in one tap.
4. Stop at quote-ready (nothing open that changes price, timeline or scope).
5. Never send identical question text twice; ask a decision at most twice.
6. Keep v1 selectable (`agent.version = 1`) so AgentBench can compare; new briefs use v2; briefs saved
   before v2 keep v1 behaviour.

## Alternatives considered

| Option | Why not |
| --- | --- |
| LLM-written follow-up questions | Same multi-constraint problem as ADR-0004; needs a key |
| Sampling-based EIG/UoT simulation | Options are enumerated, so EIG and lookahead are exact without model calls |
| Keep recording "Not sure" as an answer | Produces false decisions; the costliest error for a freelancer |
| Always ask all open decisions | Penalised by CLAM / Zhang et al.; clients stop answering |

## Consequences

- AgentBench (dev, 12 personas): wrong decisions 2 → 0, "Not sure" recorded as settled 12 → 0,
  correct 98.6% → 99.3%, quote-ready 83.3% → 100%; questions 9.7 → 10.0.
- AgentBench (held-out, 5 personas, not tuned): wrong 1 → 0, false-settled 7 → 0, correct 82.4% → 84.3%,
  quote-ready 40% → 40%; questions 8.0 → 9.0.
- Plain template order still has the best speed metric (area under curve), so v2's gain is in
  correctness and safety, not in fewer questions.
- Some low-impact decisions (e.g. style of a report) are no longer asked automatically; the freelancer
  can still add them.
