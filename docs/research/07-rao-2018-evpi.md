# Rao & Daumé III (2018), Learning to Ask Good Questions: Ranking Clarification Questions using Neural Expected Value of Perfect Information

- Citation: S. Rao, H. Daumé III. ACL 2018. arXiv:1805.04655.
- Read: full text, 10 pages (sections 1–7, Tables 1–2).

## What the paper does

Ranks candidate clarification questions for an under-specified post with **expected value of
perfect information (EVPI)**: `EVPI(q | p) = Σ_a P(a | p, q) · U(p + a)` — the expected usefulness of
the post *after* it is updated with each possible answer, weighted by how likely that answer is.
Data: 77,097 (post, clarification question, answer) triples from StackExchange (askubuntu, unix,
superuser); candidates are the questions asked on the 10 most similar posts (Lucene TF-IDF).
500 test posts annotated by 10 Upwork experts in pairs ("best" and "valid" questions).

## Results

- EVPI beats random, bag-of-ngrams, a SemEval community-QA ranker and equally sized neural
  baselines: p@1 27.7 vs 17.5 (random) against the union of "best"; MAP 49.2 vs 42.1 against
  valid questions. Models that **look at likely answers** beat models that look only at the question.
- Experts barely agree on the single best question (κ = 0.15) but agree on whether a question is
  valid (0.58; 0.87 when "best" of one is "valid" for the other); 85% of posts have > 2 valid questions.
- The motivating example: a question that is **too specific** ("Are you running Ubuntu 14.10 kernel
  4.4.0-59 on x86_64?") is bad because a "No" or "I don't know" answer gives little help; an
  **unanswerable** question (make of the wifi card) is bad because its answer is unlikely to come.
- Future work named: templates with slots ("What version of __ are you running?"), multi-turn RL.

## What BriefReady takes from this

1. **Rank by value of the answer, not only by its entropy.** Our v1 score used information gain
   (how evenly the options split). EVPI adds: how much the *brief* improves once the answer arrives.
   In BriefReady an answer can settle its own decision **and** cascade — prune a follow-up
   (cash on delivery removes "payment account"), settle dependents, unblock the quote. v2 counts the
   expected number of decisions settled or pruned, weighted by answer probability.
2. **Answerability.** A question the client is unlikely to be able to answer (payment-gateway
   accounts, hosting, store developer accounts) has low expected value however important it is.
   v2 gives every slot an answerability estimate, discounts the score by it, and always offers a
   "Not sure — please suggest" option so an "I don't know" still moves the brief (it becomes a
   proposal the freelancer makes and the client confirms).
3. **Evaluate against sets of acceptable questions, not one gold question**, because experts agree on
   validity, not on the single best. Our simulated-client benchmark scores the *outcome* (decisions
   settled per question asked) instead of matching a reference question list.
4. **Templates with slots are the practical form** — already our design (ADR-0004).
