# Research review and the final plan it led to

Six papers were read in full (not only abstracts). One note per paper is in this folder; each ends
with the design decisions BriefReady takes from it. This page connects them into the final plan.

| # | Paper | Venue | What it settles for BriefReady |
| --- | --- | --- | --- |
| 1 | [Femmer et al., Requirements Smells](01-femmer-2017-requirements-smells.md) | JSS 2017 | Which vague-word checks are precise enough to run; findings need a location and a one-click dismiss |
| 2 | [Veizaga et al., Paska](02-veizaga-2024-paska.md) | TSE 2024 | Detection must come with a fix; layered cheap detectors; dev/held-out evaluation protocol |
| 3 | [Shen et al., Follow-up question generation](03-shen-2025-follow-up-questions.md) | arXiv 2025 | 14 interviewer mistakes; LLMs rarely avoid all at once → template questions + a Question Critic |
| 4 | [Kobalczyk et al., Active task disambiguation](04-kobalczyk-2025-active-task-disambiguation.md) | ICLR 2025 | Rank questions by expected information gain minus cost; balanced small option sets |
| 5 | [Gao et al., ALCE citations](05-gao-2023-alce-citations.md) | EMNLP 2023 | Evidence must be extracted with the fact; a citation gate raises trust; metrics for receipts |
| 6 | [K C et al., Demystifying feature requests](06-kc-2025-feature-requests.md) | RE 2025 | LLM "missing info" precision ≈ 0.58 → missing items come from a checklist; spans not strings; ask goal first |

## Second review (Round 3 prep): eight papers on clarifying-question agents

| # | Paper | Venue | What it changed in the Clarify Agent (v2, docs/AGENT.md) |
| --- | --- | --- | --- |
| 7 | [Rao & Daumé, EVPI](07-rao-2018-evpi.md) | ACL 2018 | Value = expected usefulness of the answer; answerability; evaluate against sets of good questions |
| 8 | [Kuhn et al., CLAM](08-kuhn-2023-clam.md) | 2023 | Ask selectively; penalise needless questions; simulated users with privileged information |
| 9 | [Li et al., GATE](09-li-2023-gate.md) | 2023 | Low-effort yes/no confirmations; users contradict themselves; measure speed of settling |
| 10 | [Andukuri et al., STaR-GATE](10-andukuri-2024-star-gate.md) | COLM 2024 | Persona styles + controls; an agent that only asks fails; never fill from un-elicited info |
| 11 | [Zhang et al., future turns](11-zhang-2025-future-turns.md) | ICLR 2025 | Judge questions by the outcome after the answer; "Overton" defaults instead of asking |
| 12 | [Hu et al., UoT](12-hu-2024-uncertainty-of-thoughts.md) | NeurIPS 2024 | One-step lookahead (follow-ups unlocked/pruned); partial answers; SR/MSC/MCL metrics |
| 13 | [Handa et al., OPEN](13-handa-2024-open.md) | 2024 | Explicit state beats transcripts; never repeat a question in the same words |
| 14 | [Mu et al., ClarifyGPT](14-mu-2023-clarifygpt.md) | FSE 2024 | Never ask what the input already answers; simulation is optimistic |

## Five findings that shape the product

1. **Dictionary checks work only for some kinds of vagueness.** Femmer et al. measured 0.70–0.96
   precision for subjective language, ambiguous adjectives/adverbs, loopholes and non-verifiable
   terms, but 0.26–0.49 for pronouns, negatives, comparatives and superlatives. Comparatives tied to
   an absolute number were not vague at all. *→ The Vagueness Lens uses only the precise categories
   plus freelance-specific time/budget/revision words, and a number cancels time/size vagueness.*

2. **Smells cannot find what is missing; a domain model can.** Femmer et al. conclude incomplete
   domain information is undetectable "unless formalizing the concepts of the domain"; Paska covers
   only completeness inside a sentence; an LLM asked for missing information over-predicts
   (precision ≈ 0.58, K C et al.). *→ The Gap Map: a per-project-type checklist of the decisions a
   project needs. "Missing" is decided by code against that checklist, never by the model.*

3. **A fact needs its receipt at creation time.** In ALCE, post-hoc citing collapses citation
   recall (26.7 vs 73.6) and even the best models leave ~50% of ELI5 answers unsupported.
   *→ Quote Lock: the rule engine creates items from spans; AI items must bring an exact quote and
   are blocked when it is not in the message. Number Guard checks numbers in the label against the
   quote.*

4. **The best question is the one that splits the remaining possibilities evenly, at low effort.**
   Kobalczyk et al.: maximise EIG − cost; uniform priors beat the model's own (average-user) prior.
   *→ Every question has an enumerated option set, so EIG = log₂(k) is exact and free; the score is
   impact × EIG × (1 + dependents) − effort. Gaps are asked, never filled with a guessed default.*

5. **LLM-written questions are good one constraint at a time, but rarely all at once.** Shen et al.:
   1/30 generated questions avoided all 14 interviewer mistakes. *→ Client-facing questions come from
   reviewed templates that quote the client's own words; a rule-based Question Critic checks length,
   jargon, double questions and missing options, including on questions the freelancer edits.*

## What this changes in the Round 1 plan

| Round 1 plan | Final plan after the review | Why |
| --- | --- | --- |
| AI reads the message, code verifies | Rules read first and alone produce a complete brief; AI is an optional second reader whose proposals pass Quote Lock | ALCE, K C et al.: model output unreliable as a source of facts or of "missing" items |
| Question ranking "illustrative" (blocks × openness × dependents) | Openness is now the exact expected information gain log₂(k) of the question's options; an effort cost is subtracted | Kobalczyk et al. |
| Question Critic planned for Round 3 | A rule-based Question Critic ships in Round 2 as a lint on templates and on edited questions | Shen et al. side study |
| Vagueness Lens: "ASAP, jaldi, modern" word list | Lens limited to high-precision categories; numbers cancel time/size vagueness; "should" not flagged; "X or Y" flagged as an undecided choice | Femmer et al. (precision table, "should" finding), Paska (coordination ambiguity) |
| Gap Map per project type | Unchanged in idea; now explicitly the domain model that detects missing decisions; every type has a goal slot asked first and an acceptance slot | Femmer RQ3, K C et al. interviews |
| BriefBench: 40 labelled requests | Same, plus protocol: two independent annotators, kappa per category, dev/held-out split, saturation rule | Paska, K C et al. |

## Evaluation targets (unchanged numbers, sharper definitions)

- **Quote precision 100%**: share of shown confirmed/unclear items whose quote is an exact span of
  the message. Guaranteed by construction and asserted by tests.
- **Number fidelity 100%**: share of items whose numbers equal a number in their quote.
- **Gap recall ≥ 80%**: share of gold missing/unclear decisions that BriefReady lists.
- **False flags ≤ 20%**: share of flagged unclear items a human labels as clear.
- **Question Critic pass rate 100%** on all shipped templates.

## Sources

- H. Femmer, D. Méndez Fernández, S. Wagner, S. Eder. Rapid quality assurance with Requirements Smells. JSS 123, 2017. https://arxiv.org/abs/1611.08847
- A. Veizaga, S. Y. Shin, L. C. Briand. Automated Smell Detection and Recommendation in Natural Language Requirements. IEEE TSE, 2024. https://arxiv.org/abs/2305.07097
- Y. Shen, A. Singhal, T. Breaux. Requirements Elicitation Follow-Up Question Generation. 2025. https://arxiv.org/abs/2507.02858
- K. Kobalczyk, N. Astorga, T. Liu, M. van der Schaar. Active Task Disambiguation with LLMs. ICLR 2025. https://arxiv.org/abs/2502.04485
- T. Gao, H. Yen, J. Yu, D. Chen. Enabling Large Language Models to Generate Text with Citations. EMNLP 2023. https://arxiv.org/abs/2305.14627
- P. K C, R. Ghandiparsi, T. Herron, J. Heaps, M. B. Hosseini. Demystifying Feature Requests: Leveraging LLMs to Refine Feature Requests in Open-Source Software. RE 2025. https://arxiv.org/abs/2507.13555
