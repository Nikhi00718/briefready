# Shen, Singhal, Breaux (2025), Requirements Elicitation Follow-Up Question Generation

- Citation: Y. Shen, A. Singhal, T. Breaux. *Requirements Elicitation Follow-Up Question Generation*. arXiv:2507.02858 (2025), Carnegie Mellon University.
- Read: full text, 13 pages, including prompts (Fig. 1), Table I and threats to validity.

## What the paper does

Studies whether GPT-4o can write the follow-up questions an interviewer asks during requirements
elicitation. Data: 14 recorded 20-minute interviews (apartment, restaurant, hiking, clinic finding)
by trained interviewers; 146 follow-up questions with their context.

1. **Study 1 (RQ1–2)**: how much context a follow-up needs, a typology of follow-ups, and
   GPT-4o vs human questions with minimal guidance (20 questions, 128 Prolific raters, 6-point
   scales for relevancy, clarity, informativeness — Grice's maxims).
2. **Study 2 (RQ3)**: can GPT-4o tell whether a question shows one of 14 interviewer mistakes
   (30 questions × 14 criteria = 420 judgments vs a human analyst)?
3. **Study 3 (RQ4)**: when told which mistake to avoid, are GPT-4o's questions better than a
   human analyst's (128 blind pairs, mixed-effect Bradley–Terry model)?

### The 14 mistake criteria (Sect. III-C), synthesised from 14 papers

Follow-up mistakes: fail to elicit tacit assumptions; fail to consider alternatives; no
clarification when unclear; no clarification when contradictory; fail to elicit tacit knowledge.
Framing mistakes: generic/domain-independent question; too long or articulated; jargon; technical
question; inappropriate to the person's profile; asking the stakeholder for solutions; mixing
several requirements in one question; vague question with several readings; vague question with no
reasonable meaning.

### Follow-up typology (Fig. 2b, n = 146)

Topic change 71, answer probing 27, confirmation 13, question probing 13, alternative-seeking 11,
preference-seeking 6, clarification 5.

## Results

- Context: 71/146 follow-ups need no prior turn, 104/146 at most one, **98% at most four turns**.
- Minimal guidance: GPT-4o vs human, no significant difference (relevancy p = 0.08, clarity 0.10,
  informativeness 0.17).
- Mistake classification: GPT-4o agrees with the human analyst on 81% of 420 judgments; weakest
  on "no clarification when unclear" (60%) and "fail to elicit tacit assumptions" (66.7%).
- Mistake-guided generation: GPT-4o's question preferred in 87/128 pairs (68%); estimated 93.5%
  probability of a better mistake-avoiding question; higher relevancy/clarity/informativeness
  (p ≤ 1.8×10⁻⁵).
- **Side study — all 14 constraints at once: only 1/30 generated questions avoided every mistake**;
  28/30 avoided at least 11. Worst avoidance: "fail to consider alternatives" 26.7%, "multiple
  kinds of requirements" 60%.
- Prompt lessons (Sect. V-A): capitalised role labels (INTERVIEWER / INTERVIEWEE) cut role
  confusion; positive framing beats negation; one-shot examples for the hard criteria; explicit
  step-by-step instructions for classification.

## Limitations the authors state

Preference elicitation in four consumer domains only; Prolific raters are not trained analysts;
interviewers were graduate students; hallucination was not measured — a polished-looking question
may still miss domain information; GPT-4o-specific prompts.

## What BriefReady takes from this

1. **Questions are templates written against the mistake list, not free generation.** Because an
   LLM satisfied all 14 constraints at once in only 1 of 30 cases, every client question in
   BriefReady comes from a hand-written, reviewed template per decision slot: one decision per
   question, plain words, no jargon, tap options, always an "Other" box. The optional AI layer
   never writes client-facing questions in Round 2.
2. **Question Critic as a lint.** The framing mistakes that are mechanically checkable become rules
   run on every question, including ones the freelancer edits: too long (word limit), jargon list
   (API, CMS, SSL, SEO, hosting …), more than one question mark / "and"-joined asks, asking the
   client for a technical solution, missing options. Templates are unit-tested against the same rules.
3. **Use the typology to choose the question form.** Unclear item → *clarification* that quotes the
   client's own word ("You said 'quickly' — which fits best?"). Missing item → *question probing*.
   An assumption the freelancer made → *confirmation* ("I've assumed X — is that right?").
   "X or Y" → *preference-seeking* ("one of them, or both?"). Always offer alternatives (the most
   often missed criterion).
4. **Short context is enough.** 98% of follow-ups need ≤ 4 turns, so the Clarify Agent plans the next
   round from the current brief and the latest answers only; no long chat history is stored or sent.
5. **Prompt design for the optional AI extractor**: capitalised section labels (CLIENT MESSAGE,
   PROJECT TYPE), positive instructions, a one-shot example, and a fixed JSON schema.
6. **Measure questions on relevancy, clarity, informativeness** in the Round 3 user test, the same
   Gricean criteria, so results are comparable.
