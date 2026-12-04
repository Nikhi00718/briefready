# Femmer et al. (2017), Rapid Quality Assurance with Requirements Smells

- Citation: H. Femmer, D. Méndez Fernández, S. Wagner, S. Eder. *Rapid quality assurance with Requirements Smells*. Journal of Systems and Software 123 (2017). doi:10.1016/j.jss.2016.02.047. arXiv:1611.08847.
- Read: full text, 47 pages, including Tables 6–10 and Appendix A.

## What the paper does

Transfers the idea of code smells to natural-language requirements. Defines eight smells from the
ISO/IEC/IEEE 29148 "requirements language criteria", builds a detector (Smella, on ConQAT), and
evaluates it on 266,432 words: Daimler (automotive, 323 requirements), Wacker Chemie (53 use cases),
TechDivision (1,082 user stories for web shops, CRM, CMS) and 51 student specifications.

### Definition (Sect. 3.1)

A Requirements Smell is "an indicator of a quality violation, which may lead to a defect, with a
concrete location and a concrete detection mechanism". Four properties: it indicates a quality
violation; it does **not** necessarily lead to a defect and must be judged in context; it points to a
concrete location (a word or a sequence); it has a concrete, automatable detection mechanism.

### The eight smells and how Smella detects them (Sect. 3.2, Table 3)

| Smell | Example terms | Detection |
| --- | --- | --- |
| Subjective language | user friendly, easy to use, cost effective | dictionary |
| Ambiguous adverbs and adjectives | almost always, significant, minimal | dictionary |
| Loopholes | as far as possible, if possible | dictionary |
| Open-ended, non-verifiable terms | sufficient, as required | dictionary |
| Superlatives | highest, best | morphology / POS |
| Comparatives | more exact, better | morphology / POS |
| Negative statements | must not | POS + dictionary |
| Vague pronouns | which, it, this | POS (substituting pronouns) |

Pipeline: parse artifact into items → annotate (POS, morphology, lemmas) → identify findings →
present them "in a spell checker style", with hover explanations, a review status per finding
(accept / reject / custom), a blacklist for rejected findings, and per-smell on/off switches.

## Results that matter for us

- Prevalence: about 44 findings per 1,000 words; the count tracks document size (Spearman 0.9).
- **Precision per smell (Table 7)**: subjective language 0.96; ambiguous adverbs/adjectives 0.81;
  loopholes 0.72; non-verifiable terms 0.70; superlatives 0.49; comparatives 0.48; negative words
  0.33; vague pronouns 0.26. Average 0.59, overall 0.48.
- **Recall (Table 8)**: 0.82 average (ambiguity-related smells grouped 0.86; comparatives 0.95;
  superlatives 0.50 on 4 data points).
- Why false positives happen: grammatical errors and dialect in real text; pronouns whose referent is
  obvious; comparatives and negatives that sit inside a **condition with an absolute number**
  ("if the system takes more than 1 second") and are therefore precise, not vague.
- Practitioner relevance (TechDivision, 20 findings): 65% relevant, 45% not previously noticed,
  50% would be fixed, 40% immediately. Typical true positive: "displayed more clearly" — "no
  developer could implement this story properly" and it caused long estimation discussions.
- The "should" loophole: important where text is legally binding, low risk in agile teams ("if you
  are told that you should take out the trash, you understand that it is an imperative").
- Findings in the "so that …" reason part were judged less relevant than findings in the feature part.
- RQ3 (Fig. 11): smells catch representation problems and under-specified quality requirements;
  **incomplete or incorrect domain information cannot be detected "unless formalizing the concepts
  of the domain"**.
- Practitioners accept tooling only if it adds no effort and fits the existing tool chain.
- Low precision is tolerable "when there is little or no cost in checking false alarms" (Menzies);
  checking a finding takes seconds.

## Limitations the authors state

Dictionaries are incomplete; German morphology made some smells harder; the four ambiguity smells
were not cleanly separable; generalisation beyond the studied contexts is not shown.

## What BriefReady takes from this (design decisions)

1. **Vagueness Lens = dictionary smells only, the high-precision ones.** We implement subjective
   language, ambiguous adjectives/adverbs, loopholes and non-verifiable terms (0.70–0.96 precision)
   plus freelance-specific time, budget and revision words. We do **not** flag vague pronouns (0.26)
   or negatives (0.33): in a chat message they would be mostly noise.
2. **Numbers cancel vagueness.** A comparative or approximator attached to an absolute number is not
   flagged as vague time/size language ("within 2 weeks", "more than 5 pages"); budget approximators
   ("around ₹25k") are kept because the reading (fixed vs ceiling) changes the quote.
3. **"should" is not flagged** in client chat: it is an imperative there (TechDivision finding).
4. **Every finding has a concrete location** — the exact span in the client's message — and is shown
   spell-checker style, with an explanation and possible readings.
5. **Findings are reviewable and dismissible** (Smella's accept/reject/blacklist). In BriefReady a
   freelancer can mark an unclear item as clear ("I know what they mean") in one click, which is cheap
   enough to make a ~0.7–0.9 precision detector worth running.
6. **Missing information needs a domain model.** Femmer shows smells cannot find incomplete domain
   information. BriefReady therefore adds the **Gap Map**: a per-project-type checklist of decisions
   (pages, payments, content owner, deadline, …). This is the formalised domain the paper says is needed.
7. **Prioritise by impact.** Findings in low-impact parts were judged less relevant, so BriefReady
   ranks open items by what they block (price, timeline, scope) instead of listing them flat.
8. **Fit the existing workflow**: paste from WhatsApp/email in, copy or share out; no new tool chain.
