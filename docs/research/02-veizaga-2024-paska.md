# Veizaga, Shin, Briand (2024), Automated Smell Detection and Recommendation in Natural Language Requirements (Paska)

- Citation: A. Veizaga, S. Y. Shin, L. C. Briand. IEEE Transactions on Software Engineering, 2024. arXiv:2305.07097v2.
- Read: full text, 26 pages, including Tables 3, 5–18 and the discussion of failure cases.

## What the paper does

Paska takes free natural-language functional requirements, detects nine smells, and — the new part
compared with Smella — **recommends a fix**: one of 10 sentence patterns from the controlled
language Rimay (scope? condition? actor must action). Industrial case study in finance: 13 SRSs,
2,725 requirements, 115,585 words; a 1,404-requirement development set and a 1,321-requirement
evaluation set never used during development.

### Smell catalogue (Table 3)

Non-atomic requirement (more than one action), incomplete requirement (no system response),
incorrect order (condition after response), coordination ambiguity (conditions joined by "or"),
not a requirement, incomplete condition (no actor or verb), incomplete system response, passive
voice (hides the actor), not-precise verb (glossary: accomplish, consider, do, get, make, perform,
process, support, want, …).

### Method (Sect. 5)

1. Preprocess: tokenise, POS tag, constituency parse (spaCy, CoreNLP, AllenNLP).
2. Split each requirement into segments (scope / condition / system response) with 11 Tregex tree
   patterns, falling back to a keyword splitter ("when", "if", "for", "then", ";", line break) and a
   validity check of each segment's mandatory content (Table 7).
3. Detect smells per segment with four complementary techniques: Tregex patterns, 14 word-sequence
   ("structural") patterns, rules over segment order/count, and a glossary search. "No single
   technique is comprehensive enough."
4. Count segments and condition types and map the counts to a Rimay pattern (Algorithm 2).

### Evaluation design (Sect. 6)

- Ground truth from four annotators (Cohen's kappa 0.89 after training; 312 hours of annotation);
  the first author's labels were kept out of the evaluation set to avoid experimenter bias.
- Iterative development until **saturation**: batch 1 gave P = R = 0.99, batch 2 dropped to
  P 0.69 / R 0.58 because of unseen phrasing, fixes brought it to 0.92/0.94, batch 3 held at
  0.90/0.88 without changes → stop.
- Per-smell precision/recall plus micro-averaged overall P and R.

## Results

- Smell detection on the held-out set: **P = 0.89, R = 0.89** (per smell 0.62–1.00 precision).
- Pattern recommendation: **P = 0.96, R = 0.94** overall; P 0.90 / R 0.87 on requirements that
  actually had smells.
- Failure causes (Sect. 7): POS-tagger errors on domain words ("route" tagged as noun; "Status"
  tagged as verb), symbols such as "=", conditions hidden inside bullet points, and phrasings not
  seen during development. Some smells had almost no test data (≤ 2 positives).
- Limitations stated: keyword glossaries are not exhaustive but "very straightforward" to extend;
  results are from one domain (finance); Tregex patterns may be incomplete for other domains.

## What BriefReady takes from this

1. **Detection is not enough; give the fix.** Paska's gain over Smella is the recommendation. In
   BriefReady every unclear or missing item comes with its fix: the possible readings and a
   ready-to-send question with tap options.
2. **Several cheap detectors, combined.** We use the same layering: lexicon (vague words), structural
   regex patterns (money, durations, counts, dates), rules over slots (what is present or absent),
   and a glossary of features — no single detector decides alone.
3. **Coordination ambiguity ("X or Y")** is worth a rule (precision 0.82 in Paska). A client writing
   "Instagram or Facebook login" has not decided; BriefReady asks "one of them, or both?".
4. **Non-atomic requirements are split.** The deliverables checklist has one action per line, so
   each line can be ticked off and traced to its receipt.
5. **Internal vs external completeness.** Paska checks that a single requirement is self-contained.
   A client message is mostly missing whole decisions (external completeness), which Paska does
   not cover; this is why the Gap Map (per-project-type decision checklist) is our core, following
   the domain-model approach cited there (Arora et al.).
6. **Evaluation protocol for BriefBench**: separate development and held-out cases, labels made
   without looking at the tool's output, per-category precision/recall and micro-averaged totals,
   and a saturation rule (stop tuning when a new batch no longer drops the scores).
7. **Lexicons are data, not code**: glossaries live in their own modules so new phrasing found in a
   new batch is a one-line addition with a test, as Paska recommends for its glossaries.
