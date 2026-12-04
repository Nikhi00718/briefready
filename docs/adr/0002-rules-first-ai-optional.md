# ADR-0002: Rules decide; the AI is an optional second reader behind Quote Lock

- Status: accepted (2026-12-05)

## Context

The Round 1 slogan is "AI reads, code verifies, people decide". The literature review found:
LLM citations are often unsupported (ALCE: ~50% of ELI5 answers not fully supported; post-hoc
citing far worse), LLM incompleteness detection has ≈ 0.58 precision (K C et al. 2025), and an LLM
prior reflects the average user, not this client (Kobalczyk et al. 2025).

## Decision

1. The rule engine alone produces a complete brief: confirmed, unclear and missing items, questions,
   deliverables.
2. The AI (if a server key exists) may only **propose** confirmed or unclear items, each with the
   exact quote it came from. Proposals pass Quote Lock (quote must be found in the message), a slot
   cue check, and Number Guard. Failures are shown as "blocked" with the reason.
3. The AI cannot create missing items, questions, deliverables, or trigger any action.
4. The AI sees only the Privacy-Shield-masked message, wrapped as data.

## Alternatives considered

| Option | Why not |
| --- | --- |
| LLM as primary extractor, rules as fallback | Facts would depend on an unreliable source; the judge demo would depend on an API key and quota |
| LLM writes the client questions | Shen et al.: 1 in 30 generated questions avoided all 14 interviewer mistakes |
| No AI at all | Loses recall on unusual phrasing; the AI read is cheap to keep as an option |

## Consequences

- The demo works with no key; enabling AI is one environment variable.
- Hallucinated requirements cannot reach the brief as facts.
- Recall on unusual phrasing depends on lexicon growth; BriefBench tracks it.
