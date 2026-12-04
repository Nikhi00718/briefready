# Gao, Yen, Yu, Chen (2023), Enabling Large Language Models to Generate Text with Citations (ALCE)

- Citation: T. Gao, H. Yen, J. Yu, D. Chen. EMNLP 2023. arXiv:2305.14627v2.
- Read: full main text (Sect. 1–8, limitations), tables 4–9.

## What the paper does

Builds ALCE, the first reproducible benchmark for LLM answers **with citations**: given a question
and a corpus, a system must answer in statements and cite supporting passages. Three datasets
(ASQA, QAMPARI, ELI5), 1,000 questions each. Three evaluation dimensions: fluency (MAUVE),
correctness (exact-match recall of gold short answers; claim recall via NLI for ELI5), and
**citation quality**:

- **Citation recall** of a statement = 1 iff it has ≥ 1 citation and the concatenated cited passages
  entail it (NLI model TRUE, T5-11B), following the "attributable to identified sources" framework.
- **Citation precision** of a citation = 1 iff the statement is supported and that citation is not
  irrelevant (it alone does not support the statement while the rest still do).

## Results

- Even strong systems are often unsupported: on ELI5 about **50% of ChatGPT/GPT-4 generations are
  not fully supported** by their citations; ChatGPT VANILLA on ASQA reaches citation recall 73.6,
  precision 72.5.
- **Closed-book generation + post-hoc citing** has good correctness but very poor citation quality
  (ASQA citation recall 26.7 vs 73.6): text written first and matched to sources later rarely matches.
- **Reranking samples by automatic citation recall** consistently improves citation quality, confirmed
  by human evaluation (ChatGPT ASQA recall 74.7 → 79.3 human-rated).
- More passages in context do not help ChatGPT; models get distracted by irrelevant passages.
- Including at least one demonstration and comprehensive instructions improves citation quality.
- Automatic citation metrics agree with humans: Cohen's kappa 0.698 (recall), 0.525 (precision).
- Limitations: NLI cannot detect "partially supports"; claims for ELI5 may not cover all answers.

## What BriefReady takes from this

1. **A fact must be extracted together with its evidence, not cited afterwards.** ALCE's post-hoc
   citing collapses citation recall. In BriefReady the rule engine creates every confirmed item *from*
   a span of the client's message, so the receipt exists by construction; the optional AI extractor
   must return each item with the exact quote it came from.
2. **Quote Lock is a deterministic citation-recall gate.** Instead of an NLI model, BriefReady checks
   that every quote is an exact substring of the client's message (after folding case, curly quotes
   and whitespace). Items whose quote is not found are **blocked**, never shown as facts. Like
   ALCE's RERANK, filtering on citation support is what raises trust; ours costs no model call and
   cannot itself hallucinate.
3. **Existence is not support.** ALCE separates "a passage exists" from "it entails the statement".
   An exact quote can still be attached to the wrong label. BriefReady adds two cheap support checks:
   **Number Guard** (every number in a label must appear, with the same value, in its quote, and an
   approximator such as "around" keeps the item unclear), and a **slot keyword check** (an AI item's
   quote must contain a cue for the slot it claims). The remaining risk is stated in the limitations
   and is covered by the freelancer's review of each receipt.
4. **Metrics for BriefBench** follow ALCE's shape: *quote precision* (share of shown facts whose quote
   is found in the source; target 100%), *number fidelity* (share of numeric labels matching their
   quote), plus correctness against gold labels (gap recall, false-flag rate).
5. **Prompting for the AI extractor**: comprehensive instructions plus one demonstration, as ALCE
   found both improve citation quality.
