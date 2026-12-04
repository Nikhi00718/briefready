# ADR-0004: Client questions come from reviewed templates, ranked by information gain, checked by a critic

- Status: accepted (2026-12-05)

## Context

The questions are what the client sees, so their quality is the product's reputation. Shen et al.
(2025) list 14 interviewer mistakes and show an LLM rarely avoids all of them at once. Kobalczyk et
al. (2025) show question choice should maximise expected information gain minus answer cost.

## Decision

- Each Gap Map slot has a hand-written question template: a "missing" variant and an "unclear"
  variant that quotes the client's own word, 2–4 balanced options and an "Other" box.
- Score = impact × log₂(options) × (1 + 0.5 · open dependents) − effort. Impact weights: price 3, timeline 3,
  scope 2, legal 2, design 1, content 1, tech 1 (summed over the slot's impacts, capped at 8).
  Effort: 0.5 for multi-select, 0 otherwise. The goal question is pinned first when missing
  (K C et al.: developers ask "why" first); a score bonus was tried and was too weak to do this.
- A rule-based Question Critic runs on every template in tests and on every edited question in the UI.

## Alternatives considered

| Option | Why not |
| --- | --- |
| LLM-generated questions | Multi-constraint failure (1/30), cost per call, needs a key |
| Flat ordering by slot list | Ignores that some answers matter more for the quote |
| Sampling-based EIG (paper's method) | Needs N·M model calls; our option sets are enumerated, so EIG is exact |

## Consequences

- Questions are consistent, testable and free to generate.
- New project types need their templates written and critic-clean, which `tests/critic.test.ts` enforces.
