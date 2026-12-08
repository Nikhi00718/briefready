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
