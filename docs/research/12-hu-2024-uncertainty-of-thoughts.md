# Hu et al. (2024), Uncertainty of Thoughts: Uncertainty-Aware Planning Enhances Information Seeking in Large Language Models (UoT)

- Citation: Z. Hu, C. Liu, X. Feng, Y. Zhao, S.-K. Ng, A. T. Luu, J. He, P. W. Koh, B. Hooi. NeurIPS 2024. arXiv:2402.03271v3.
- Read: full main text (Sects. 1–6, Tables 1–2, Figs. 2–4).

## What the paper does

A Questioner tries to identify an unknown true option ω in a possibility set Ω (20 Questions,
simplified medical diagnosis, troubleshooting). For each candidate question, UoT **simulates a few
steps of future questions and answers**, scores each answer node by information gain (for a yes/no
split `IG = −p_A log p_A − p_N log p_N`, sharpened by a λ term), **accumulates rewards down the tree
and propagates expected reward back up** (`Re = p_A·Re(yes) + p_N·Re(no)` at answer nodes), and asks
the question with the highest expected total reward. Uniform prior over Ω "due to the lack of an
informative prior". Closed-set (Ω known) and open-set variants.

## Results

- Across 5 LLMs and 5 datasets, success rate +38.1% on average over direct prompting; GPT-4 closed
  set: DX diagnosis 97.0%, MedDG 88.0%, troubleshooting 67.3% (from 43.7%).
- Also **fewer turns**: metrics are success rate (SR), mean conversation length in successful cases
  (MSC) and over all cases (MCL); e.g. DX MSC 2.0 vs 3.0–3.5.
- At equal token budget UoT still beats ToT/CoT-SC; replacing self-evaluation rewards with the
  uncertainty reward improves ToT by 5.9% on average, and removing it from UoT hurts.
- One-step lookahead already gives most of the benefit; depth limited to 3 for cost.
- Limitations: answers that only partly eliminate possibilities ("no fever" does not rule out
  COVID) and overlapping answer sets are not modelled; Bayesian updating is suggested instead.

## What BriefReady takes from this

1. **Look one step ahead.** A question's value includes what its answer does *next*: in BriefReady
   answers activate or prune follow-up decisions (payments → payment account; web-only app →
   store account). v2 adds a **one-step lookahead term**: expected number of follow-up decisions
   pruned or settled by the answer, using each option's probability. This is UoT's reward
   propagation computed exactly over our enumerated options, with no simulation cost.
2. **Report success and length together** — the benchmark reports success rate, questions per
   successful case and questions per case (SR / MSC / MCL analogues).
3. **Ablations at equal budget.** The benchmark compares v1 scoring, v2 scoring, template order and
   random order with the same round and question limits.
4. **Partial answers exist.** "Not sure", "maybe next month", "depends" do not settle a decision.
   v2 parses free-text answers with the same Vagueness Lens and keeps the decision open (with a
   narrower follow-up) when the answer is itself vague — instead of recording it as settled.
