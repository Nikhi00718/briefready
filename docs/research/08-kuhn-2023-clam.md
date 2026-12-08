# Kuhn, Gal, Farquhar (2023), CLAM: Selective Clarification for Ambiguous Questions with Generative Language Models

- Citation: L. Kuhn, Y. Gal, S. Farquhar. arXiv:2212.07769v2 (2023), University of Oxford (OATML).
- Read: full main text (Sects. 1–7, Tables 1–2, Figs. 1–7).

## What the paper does

Shows that LLMs rarely ask for clarification and instead answer one reading of an ambiguous
question. CLAM = detect ambiguity (few-shot classifier on the token probability of "ambiguous:
True") → ask one clarifying question → answer with the clarification. Introduces **Ambiguous
TriviaQA** (200 paired ambiguous/precise questions) and an **automatic evaluation protocol in which
an "oracle" model with privileged information (the precise question) plays the user**.

## Results

- Adjusted accuracy (correct = 1, ×0.8 penalty whenever the model asks about an *unambiguous*
  question) improves by about 20 points over default GPT on mixed data.
- **Always asking** improves ambiguous questions but is penalised on clear ones and "sometimes
  actually hurts accuracy by leading the conversation off-topic"; a prompt that merely says "ask
  if ambiguous" rarely asks.
- Ambiguity detection AUROC well above 0.5 on all four datasets; clarifying questions correct in
  84–99% of manual checks; the simulated user answered correctly in 98.8% (TriviaQA), 98.7%
  (CLAQUA II) but only 67.7% when it had to separate two entities (CLAQUA I).
- Authors argue evaluation should move "towards evaluation data-generating processes rather than
  evaluation data sets".

## What BriefReady takes from this

1. **Selective asking with a cost for needless questions.** The agent's success is not "asked many
   questions" but "settled the brief with few questions". The new benchmark scores
   decisions settled **per question asked** and penalises questions about decisions the client had
   already made clearly (the clear-request case must produce almost no questions).
2. **Simulated clients with privileged information.** Each benchmark case has a hidden "true brief"
   (what the client would answer for every decision). A deterministic simulated client answers the
   agent's questions from it — including "not sure" for things this client does not know and free
   text in their own words — so multi-round behaviour can be measured and compared reproducibly.
   Because our simulator is code, not an LLM, it has none of CLAM's 67.7%-style oracle errors.
3. **Repeat until unambiguous** (CLAM's stated future work) is our round loop; the stop rule must be
   explicit (see Kobalczyk et al. and the v2 stop rule on quote readiness).
