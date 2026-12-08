# Andukuri, Fränken, Gerstenberg, Goodman (2024), STaR-GATE: Teaching Language Models to Ask Clarifying Questions

- Citation: C. Andukuri, J.-P. Fränken, T. Gerstenberg, N. D. Goodman. COLM 2024. arXiv:2403.19154v3.
- Read: full main text (Sects. 1–8, Algorithm 1, Figs. 1–5).

## What the paper does

Self-improvement loop for a *Questioner* model (Mistral-7B-Instruct) that elicits the hidden
preferences of a *Roleplayer* (Mixtral-8x7B playing a persona) before answering an everyday task.
25,500 persona–task pairs (550 tasks × 110 GPT-4-generated personas, split so test personas and tasks
are unseen). An *Oracle* (GPT-4) that sees the persona writes a gold response; each simulated
conversation (≤ 3 turns, 10 samples per pair) is scored by the log-probability the **base** model
assigns to the gold response given the conversation; the best conversation per pair is kept and the
Questioner is fine-tuned on it (expert iteration), **plus its own responses as regularisation**.

## Results

- Gold-response log-probability rises across iterations; responses win **72%** against the initial
  model after two iterations (GPT-4 judge, order randomised).
- **Control "Q-Random"**: answer the same questions with a *different* persona's information — the
  gap to the real condition isolates persona-specific information from generically useful questions.
- Ablations: training on questions only makes the model **forget to answer and keep asking** (win
  rate falls); training on gold responses causes **hallucinated details** that were never elicited
  (win rate drifts to 50%).
- Generalisation: with other roleplayers win rates drop to 65% / 62% — robustness to the *kind of
  user* is limited when training used one roleplayer.
- Most of the gain arrives after the first iteration; conversations were capped at 3 turns.

## What BriefReady takes from this

1. **Benchmark with personas and a control.** Our simulated clients come in several *styles* (clear,
   terse, vague, unsure, contradicting, Hinglish) so the agent is not tuned to one kind of client, and
   every agent strategy is compared against a **random-order** and a **template-order** policy as controls.
2. **An agent that only asks is a failure.** The objective is a usable brief, so v2's stop rule ends
   questioning as soon as the price-blocking decisions are settled (quote-ready), and the round size
   shrinks as fewer decisions matter — the analogue of STaR-GATE's response regularisation.
3. **Never fill from what was not elicited.** STaR-GATE's gold-response ablation hallucinated
   un-elicited details. Our simulator holds a hidden "true brief", but the engine never reads it;
   the agent may only use the message and the answers (tested: the agent API has no access to the
   simulator's truth).
4. **Three rounds is a sensible cap** — consistent with STaR-GATE's 3-turn conversations and our v1 rule.
