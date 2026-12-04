# Kobalczyk, Astorga, Liu, van der Schaar (2025), Active Task Disambiguation with LLMs

- Citation: K. Kobalczyk, N. Astorga, T. Liu, M. van der Schaar. *Active Task Disambiguation with LLMs*. ICLR 2025. arXiv:2502.04485.
- Read: full main text (Sect. 1–5) and Appendices B, C (Algorithms 2–4), F (cost analysis); skimmed D/E (prompts, extra tables).

## What the paper does

Gives a formal definition of an ambiguous task and treats "which clarifying question to ask" as
Bayesian Experimental Design (BED).

- A problem statement S = (requirements R, context C). Let H be the set of solutions that satisfy R
  and H* the solutions the user would actually accept. **S is ambiguous when H is a proper superset
  of H\***. Every question–answer pair adds a requirement and shrinks H toward H*.
- The value of a question is its **expected information gain** EIG(q). With no trusted prior
  (uniform over H), EIG is maximised by the question whose possible answers **split H into equally
  sized parts**; more possible answers can give more gain, but raise the person's effort to answer.
  Authors' conclusion: questions with **a small set of answers that split the space evenly** balance
  gain against mental load.
- Utility of a question: **U(q) = EIG(q) − c(q)**, with c the cost of getting the answer (e.g.
  length of question or of expected answer).
- Method: sample N candidate solutions and M candidate questions from the LLM, answer every question
  for every solution, estimate EIG from the answer distribution (entropy of the answer split), ask the
  best one, turn the answer into a new requirement, repeat (Algorithm 2).

## Results

- 20 Questions (animals, 10 rounds, 15 targets × 5 seeds): EIG-uniform beats zero-shot "implicit"
  questions and Tree-of-Thought selection for GPT-3.5 and GPT-4o-mini; the gap shrinks for stronger
  models.
- **EIG-uniform beats EIG-logprobs**: using the LLM's own probabilities as the prior is worse,
  because the model is biased toward the average user rather than this user.
- Filtering sampled solutions against the requirements (self-check) matters more as requirements
  accumulate (hallucinated incompatible solutions grow).
- Code generation (HumanEval, APPS; 48 non-trivial tasks): EIG-selected test-case questions give
  higher accuracy after 4 questions; open questions carry more information than yes/no but cost the
  human more effort.
- Cost: EIG selection needs O(N + M + N·M) LLM calls per step (Appendix F).
- Stated limitations: detecting *whether* a task is ambiguous and deciding *when to stop asking*
  are left open; humans may answer wrongly or "I don't know", which the model treats as noise.

## What BriefReady takes from this

1. **Ranking questions = expected information gain × impact − cost**, computed in closed form.
   In BriefReady every open decision has an enumerated option set (from the Gap Map template), so the
   partition of the solution space is known without sampling any LLM: for k roughly balanced options,
   EIG = log₂ k bits. An *unclear* item's options are the readings of the client's word (often 2–3);
   a *missing* item's options are the template's choices (3–4). This is the "openness" factor in the
   score, computed exactly with zero model calls (the paper's method would need N·M calls).
2. **Impact weight.** The paper assumes all solutions matter equally. A freelancer needs the decisions
   that move the quote first, so each slot carries weights for what it blocks (price, timeline,
   scope, design, content). Score = impact × EIG × (1 + dependents) − cost.
3. **Cost term.** Multi-select and free-text questions cost the client more effort; they get a small
   penalty, matching U(q) = EIG − c(q).
4. **Small, balanced option sets.** Every template offers 2–4 mutually exclusive options plus
   "Other". Templates are reviewed so options split the plausible answers roughly evenly.
5. **Don't let the model's prior fill gaps.** EIG-logprobs losing to EIG-uniform is direct evidence that
   an LLM's default guess reflects the average user, not this client. BriefReady never fills a gap
   with a guessed default; the gap becomes a question (and an "Assumption" only if the freelancer
   writes it in by hand).
6. **Each answer becomes a requirement with a receipt** (the paper's `transform_to_requirement`):
   in BriefReady an answer creates a confirmed item citing "answer 2, round 1".
7. **Answers prune the plan.** Some answers remove later questions (e.g. "pay on delivery" removes
   "which payment gateway?"), the same shrinking of H the paper describes.
8. **Explicit stopping rules**, because the paper leaves stopping open: stop when every slot is
   settled, after 3 rounds, at 5 questions per round, or when the freelancer presses Stop.
