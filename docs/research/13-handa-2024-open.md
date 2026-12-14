# Handa et al. (2024), Bayesian Preference Elicitation with Language Models (OPEN)

- Citation: K. Handa, Y. Gal, E. Pavlick, N. Goodman, J. Andreas, A. Tamkin, B. Z. Li. arXiv:2403.05534 (2024).
- Read: full main text (Sects. 1–8, Figs. 1–4, limitations).

## What the paper does

OPEN combines an LM with **Bayesian optimal experimental design (BOED)**: the LM proposes 10
natural-language features of the domain and ranks them (initialising a prior over the user's
preference weights); a particle filter keeps an **explicit belief** over the user's preferences;
BOED picks the pairwise comparison with the highest expected information gain; the LM turns that
abstract query into a plain-language question with examples; the answer updates the posterior.
User study (Prolific, ~40 people per condition, 5 minutes, content recommendation), metric
**time-integrated delta accuracy (TIDA)** on 15 held-out comparisons.

## Results

- OPEN beats LM-only pairwise questions and BOED-only questions shown as raw feature vectors.
- With the same questions, OPEN's explicit belief model predicts better than an LM reading the
  transcript: **LMs are weak at tracking preferences in context; explicit tracking wins.**
- Without the LM verbalisation step (users shown feature vectors) users "became significantly worse
  at accurately specifying their preferences": plain-language questions are essential.
- Users' own rankings of what matters were poor predictors of their choices.
- User feedback on LM-only open questions: repetitive, "as though it had its own agenda", asked
  "the same exact question in the same way".

## What BriefReady takes from this

1. **Keep explicit state, not a transcript.** The agent's state is the Gap Map: each decision's
   status, evidence (quotes, answers), options asked and the Decision Log — never "re-read the chat".
   v2 extends this explicit state with **conflicts** and **answer quality** (clear / vague / unsure)
   per decision, so the next question follows from tracked uncertainty.
2. **BOED for selection, language for the person.** Our scoring is the BOED part (exact EIG / EVPI
   over enumerated options); templates are the verbalisation. Both stay separate and testable.
3. **Never repeat a question in the same words.** If a decision is still open after a client
   skipped it or answered vaguely, v2 asks a *different, narrower* question (e.g. "Which date?"
   after "next month-ish"), never the identical one — the repetition users complained about.
4. **Prefer concrete choices to self-reports.** Ask "which is closer: clean and simple or bold and
   colourful", not "how important is design to you" — already our template style.
