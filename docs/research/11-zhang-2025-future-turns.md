# Zhang, Knox, Choi (2025), Modeling Future Conversation Turns to Teach LLMs to Ask Clarifying Questions

- Citation: M. J. Q. Zhang, W. B. Knox, E. Choi. ICLR 2025. arXiv:2410.13788v2.
- Read: full main text (Sects. 1–8, Tables 1–4, Figs. 1–3).

## What the paper does

Argues that LLMs answer ambiguous requests by presupposing one reading because preference labels
judge a reply **only on what came before it**. Proposes **double-turn preferences**: a clarifying
question is labelled by *what happens after the user answers it* — simulated users, each holding a
different intended reading and gold answer, answer the question; the model then answers; the
question is preferred if the final answers match more users. Ties go to answering directly (no
needless question). Evaluated on NQ-Open / AmbigQA (1,960 test questions; 1,172 ambiguous with
3.7 answers on average) with **efficiency (# model turns)** and **effectiveness (answer-set F1 over
all users' readings)**.

## Results

- Clarifying systems beat direct-answer systems on F1 (e.g. Llama3: 24.8 → 36.5).
- Scoring questions by **outcome match after the answer** beats scoring by likelihood and beats an
  off-the-shelf single-turn reward model (Starling-RM), which gave mixed results.
- A clarify-or-answer model asks on ~56% of inputs (1.56 turns) and is more accurate than a random
  policy at deciding *when* to ask (direct-answer accuracy 61.9 vs 55.4).
- Stated limitation: other dialogue acts — e.g. "Overton" answers listing a few interpretations, or
  abstaining — can be better than asking, and were not modelled.

## What BriefReady takes from this

1. **Judge a question by the brief it produces.** Our simulated-client benchmark plays each
   question to its answer and scores the *final brief* against the client's hidden intent (a
   decision counts only if the recorded answer matches the client's truth) — the double-turn idea
   applied to whole rounds.
2. **One message, many clients.** The same message ("quickly", "around ₹25k") is run against
   several personas with different hidden intents, so a question is valuable only if it separates
   them — exactly the ambiguity the paper evaluates.
3. **Efficiency and effectiveness together.** The benchmark reports questions asked and rounds used
   next to correct-settlement rate, and penalises asking about decisions already clear.
4. **Asking is not the only act — "Overton" defaults.** For low-impact decisions, stating a proposed
   default in the brief ("Assumed: 2 rounds of changes — tell me if not") can beat asking. v2 adds
   **freelancer default terms**: a low-impact open decision with a default becomes a clearly marked
   *assumption* (never a fact), listed for a single yes/no confirmation instead of a separate question.
