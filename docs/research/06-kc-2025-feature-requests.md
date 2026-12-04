# K C, Ghandiparsi, Herron, Heaps, Hosseini (2025), Demystifying Feature Requests: Leveraging LLMs to Refine Feature Requests in Open-Source Software

- Citation: P. K C et al. IEEE RE 2025. arXiv:2507.13555. University of Texas at San Antonio.
- Read: full text, 13 pages, including prompts (Listings 1–6), Tables I–VII and the developer interviews.

## What the paper does

Uses GPT-4o to (1) detect ambiguity and incompleteness in real GitHub feature requests, (2)
generate clarifying questions (CQs), and (3) interviews developers about how such defects affect
their work. Data: 476 feature requests scraped from Mastodon and Signal; 100 stratified requests
annotated by two people with Berry et al.'s ambiguity classes (lexical, syntactic, semantic,
pragmatic, vagueness) plus incompleteness, with interpretations, reasoning and CQs per defect.

- Annotation effort: 15–20 minutes per request; Cohen's kappa 0.55–0.65 for ambiguity spans,
  0.40–0.87 for incompleteness. 25/100 requests had no defect; incompleteness was the most common
  defect (57 requests), then lexical ambiguity (24).
- Detection prompts: definition + persona + instruction, zero-shot vs few-shot (paired positive and
  negative examples) vs few-shot with reasoning; 30/70 train/test split, three seeds, each prompt
  repeated 10 times.

## Results

- Ambiguity span detection, zero-shot F1 (exact match): lexical 0.65–0.69, syntactic 0.80–0.82,
  semantic ~0.81, pragmatic 0.69–0.73, vagueness 0.74–0.76. More shots without reasoning made it
  *worse*; few-shot with reasoning was worse still at 6 shots for pragmatic/vagueness (0.31–0.61).
- **Incompleteness detection: recall ≈ 1.0 but precision only 0.57–0.59** — the model over-predicts
  missing information (it often lists privacy or non-functional concerns).
- CQ generation judged correct in 164/167 test instances by the authors; LLM CQs often more detailed
  than human ones. Failure case: when the ambiguous token **occurs more than once**, the model picks
  the wrong occurrence; the authors suggest passing surrounding tokens or **indices of the exact
  occurrence**.
- Developer interviews (n = 7): top problems are lack of details (5/7) and missing information (5/7);
  **every developer's first step is to ask clarifying questions**; they start with **"why" / goal
  questions** before terminology; **testing** is the most affected downstream task.
- Limitations: two projects, moderate annotator agreement, bug reports mislabelled as features,
  small interview sample.

## What BriefReady takes from this

1. **Incompleteness must come from a checklist, not from the model.** An LLM flags "missing" with
   ~0.58 precision; a freelancer cannot afford to send clients irrelevant questions. BriefReady's
   missing items come only from the per-project-type Gap Map; AI output can never create a
   "missing" item, only propose confirmed/unclear items that Quote Lock verifies.
2. **Spans, not strings.** Every finding stores the exact character offsets of its occurrence, so a
   word that appears twice is never confused; the UI highlights the right occurrence.
3. **Ask the goal first.** When the purpose of the project is missing, the "goal" question ranks
   first and is phrased as "what should it do for your business?", matching how developers start.
4. **Acceptance matters because testing suffers most.** Every project type has an "acceptance / when
   is it done" slot, and the deliverables checklist is written as checkable items.
5. **Vagueness is the category LLMs handle reasonably (F1 ≈ 0.75)** but our dictionary approach
   matches or beats that on the high-precision terms with zero cost; the AI is an optional second
   reader, not the primary detector.
6. **BriefBench labelling protocol**: two annotators label independently, a short heuristics
   document, batches with reconciliation, and kappa reported per category.
