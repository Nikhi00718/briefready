# Clarify Agent v2 — audit, design and evaluation

Research basis: papers 07–14 in [research/](research/README.md) (read in full), plus 03–04 from Round 2.

## 1. Audit of the v1 agent

| # | v1 behaviour | Problem | Evidence |
| --- | --- | --- | --- |
| A1 | Score = impact × log₂(options) × (1 + 0.5·dependents) | Ignores whether the client *can* answer (payment-gateway accounts, store accounts) and what the answer unlocks next (follow-ups activated or pruned) | Rao & Daumé (EVPI, answerability); Hu et al. (UoT lookahead) |
| A2 | Every answer becomes a confirmed item | "Not sure", "Please suggest", "next month-ish" are recorded as **settled** decisions | UoT limitation (partial answers); our round-limit test answered "Not sure yet" and the decisions counted as settled |
| A3 | No check of answers against the message | "Under ₹15k" after "around ₹25k" silently overwrites; contradictions never surfaced | Li et al. (users contradict their own specs); Shen et al. mistake "no clarification when contradictory" |
| A4 | An unanswered question returns to the pool with identical words | Clients see the same question again | Handa et al.: users complained the bot "continued to ask the same exact question in the same way" |
| A5 | Rounds always fill up to 5 questions; stop only when everything is settled or after 3 rounds | Asks low-value questions; no notion of "enough to quote" | Kuhn et al. (penalty for needless questions), Zhang et al. (efficiency vs effectiveness), STaR-GATE (agents that only ask fail) |
| A6 | No way to propose a standard term | Every low-impact term becomes a question | Zhang et al. ("Overton" alternatives to asking), Li et al. (yes/no confirmations are least demanding) |
| A7 | Feature question offers options the client already gave | Asks what the message answers | ClarifyGPT case study (GPT-Engineer asking answered questions) |
| A8 | No measurement of agent quality | Changes cannot be compared | CLAM, ClarifyGPT, STaR-GATE, Zhang et al. all evaluate with simulated users |

## 2. v2 design

### 2.1 Question value (A1)

```
value(q) = impact × EIG(k) × answerability × (1 + 0.5 · open dependents) + lookahead − effort
lookahead = Σ over follow-ups f of  P(answer triggers f) × impact(target of f) × 0.5
```

- `EIG(k) = log₂ k` over the k answer options (uniform prior; Kobalczyk et al.).
- `answerability ∈ (0, 1]` per decision (default 1; technical account/hosting decisions 0.6–0.7).
- `P(answer triggers f)` = share of the question's options that match the follow-up rule (exact,
  uniform). Example: "How should customers pay?" — 2 of 3 options activate "payment account"
  (impact 3): lookahead = 2/3 × 3 × 0.5 = 1.0.
- The purpose question is still pinned first when missing.

### 2.2 Selective asking and stopping (A5)

- A round takes at most 5 questions **and only those with value ≥ 3.0**; others stay listed for the
  freelancer to add by hand.
- **Quote-ready stop**: when no open decision affects the price, the agent stops asking open
  questions. If assumptions are waiting (see 2.4), it plans one **confirmation round**; otherwise the
  brief is READY. Max 3 rounds and the Stop button remain.

### 2.3 Answer understanding (A2, A3)

Every answer is classified before it is applied:

| Class | Rule | Effect |
| --- | --- | --- |
| clear | one of the offered options, or free text with no vague word | confirmed item with the answer as receipt |
| delegated | "Please suggest", "Not sure", "you decide", "pata nahi", "aap batao"… | decision becomes an **assumption to propose**: if the decision has a standard term it is proposed for confirmation; otherwise the freelancer is asked to propose one |
| vague | free text containing a Vagueness Lens term ("next month-ish", "soon") | decision stays **unclear**; next round asks a narrower follow-up quoting the answer |
| conflict | the answer contradicts a number in the message (budget, pages, quantity) | decision stays **unclear**; next round asks "Earlier you wrote X, then answered Y. Which one should I use?" |

### 2.4 Standard terms instead of questions (A6)

Low-impact decisions with a sensible default (rounds of changes, payment terms, support after
launch, when it counts as done) carry a **standard term**. When such a decision is open at
quote-ready time, or the client delegates it, the agent proposes it as an **assumption** (never a
fact) and asks one cheap confirmation: `I'll plan for "2 rounds of changes". OK?` with the default
first and the alternatives after it.

### 2.5 No repeated or redundant questions (A4, A7)

- A decision asked before is re-asked only with different words (vague → narrower; skipped →
  "If you're not sure, choose 'Please suggest'"); a test asserts no client ever receives the same
  question text twice.
- Multi-select feature questions drop options the client already gave and ask "Anything else…?"
  with "Nothing else" added.

### 2.6 Explanations

Each question carries a one-line reason built from its value terms ("moves price and timeline · 4
possible answers · answer also settles: payment account"), shown in the UI and the trace.

## 3. Evaluation: AgentBench (simulated clients) (A8)

`bench/agentbench.json`: client messages, each with one or more **personas** holding a hidden true
answer for every decision (or "unknown"), and an answering style (`clear`, `vague`, `unsure`,
`contradicting`, `skipper`). A deterministic simulated client answers each question from its truth:
an offered option when one matches, its own words otherwise, "Not sure" for unknowns, vague phrasing
or a contradiction depending on style. The engine never sees the truth (Zhang et al., STaR-GATE).

Each policy runs up to 3 rounds. Metrics (per CLAM, UoT, GATE/OPEN):
- **correct settled %** — decisions whose final recorded value matches the persona's truth;
- **wrong settled %** — decisions recorded as settled with a value that does not match (the costly error);
- **questions asked** and **rounds**;
- **quote-ready rate** — all price-affecting decisions correctly settled;
- **efficiency** — correct decisions per question asked; and area under correct-vs-questions.

Policies compared at equal limits: `v1` (Round 2 agent), `v2`, `template-order`, `random-order`.

## 4. Results

From `npm run agentbench` (full table: [bench/AGENT_RESULTS.md](../bench/AGENT_RESULTS.md)).

| Split | Policy | Correct decisions | Wrong | "Not sure" recorded as settled | Questions | Quote-ready |
| --- | --- | --- | --- | --- | --- | --- |
| dev (12 personas) | **v2** | **99.3%** | **0** | **0** | 10.0 | **100%** |
| dev | v1 | 98.6% | 2 | 12 | 9.7 | 83.3% |
| dev | template order | 98.6% | 2 | 12 | 9.3 | 83.3% |
| held-out (5 personas, not tuned) | **v2** | **84.3%** | **0** | **0** | 9.0 | 40% |
| held-out | v1 | 82.4% | 1 | 7 | 8.0 | 40% |

What the numbers say, plainly:
- v2's gain is **correctness and safety**: it never records a wrong value or a "not sure" as a decision,
  on both splits, and catches contradictions and vague answers (contradicting and vague personas reach
  full marks with v2, not with v1).
- v2 asks **about the same number of questions**, a little more on held-out, because it spends some on
  repairs. Plain template order has the best speed metric (area under curve 0.819 vs v2 0.808 overall),
  so "value ordering" did not make the agent faster on this set.
- Dev personas were used while building v2, and two benchmark labels were corrected after the first
  run (documented in `bench/agentbench.json`). Held-out personas were written after v2 and not tuned on.

Update (Live Rupee Quote, docs/QUOTE.md): re-asks of skipped decisions now rank after new questions,
and a rupee term is added to the score. Current numbers are in [bench/AGENT_RESULTS.md](../bench/AGENT_RESULTS.md);
v2 without the rupee term now asks 10.2 questions on dev (was 10.0) with the same correctness.

## 5. What was found and fixed while building v2

| Found | Fix |
| --- | --- |
| Answerability discount pushed an important decision (website address) below the asking threshold | Threshold uses importance (impact × information gain); answerability only orders |
| "Quote-ready" looked only at price and dropped timeline decisions | Quote-critical = price, timeline or scope |
| Look/style weighted 1 even in design projects, where the look is the deliverable | Per-project-type impact weights (design: look = 2) |
| The conflict question ranked 6th and missed the round | Repair questions (conflict, then follow-up) rank first |
| Conflict wording "Which is right?" was flagged as leading by our own Question Critic | Reworded to "Which one should I use?" |

## 6. Code map

`src/engine/agentV2.ts` (value, lookahead, answer classification, conflict detection, drafting),
`src/engine/brief.ts` (`refreshQuestionsV2`, `proposeStandards`, `selectRoundV2`),
`src/engine/agent.ts` (`applyV2Answer`, ask log), templates' `answerability` / `standard` /
`impactWeights`, tests in `tests/agent-v2.test.ts`, benchmark in `tests/agentbench.ts` + `bench/agentbench.json`.
