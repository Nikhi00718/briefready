# Live Rupee Quote — design and evaluation

**What it does.** From the first message, BriefReady shows the freelancer a price range built from
their own rates, says which open decisions move it most (in rupees), ranks the agent's questions
by that value, and shows the range narrowing as the client answers. Every settled line carries
its receipt: the client's words or answer. The quote is private to the freelancer until they copy
the ready-made quote message.

Example (bakery sample, sample rates): `₹18k – ₹70.2k`, client budget "around ₹25k" → *may exceed*.
The client answers 5 questions → `₹28.5k – ₹44k` → with a fixed ₹25k budget, *over the budget*:
the freelancer learns before quoting that online payments or pages must be cut, or the budget raised.

## 1. Model

A **price book** per project type (`src/engine/pricing/books.ts`) maps decisions to work:

- `base` lines (set-up) and `rates` (rupees per unit; `rush` is a percentage);
- per decision, each answer option → an **effect**: one-time rate lines (quantity exact or a range,
  e.g. "3–5 pages" = 3–5 × page), a rush share, or monthly lines;
- `keys` price extracted items by lexicon key (features, platforms, design items); `parse` reads
  numbers in free text ("5 pages", "within 4 days", "2 rounds"); `countFromQuote` reads "10 instagram posts";
- `once` rates (copywriting, online payments) are charged once even when two decisions ask for them.

A decision's line is **known** (settled; from the latest client answer, else the message),
**assumed** (the agent's standard term), **open** (envelope: min..max over its answer options) or
**check** (settled in words the book cannot read; shown as a range to check by hand).

```
total = (base + Σ one-time lines) × (1 + rush% × rush share)        (lo and hi computed separately)
value(d) = width(total) − mean over answers a of width(total | d = a)
```

`value(d)` is the expected value of perfect information about decision `d`, measured as rupees of
quote range removed (Rao & Daumé 2018; uniform prior over options, Kobalczyk et al. 2025). For the
**budget** question, which does not change the work, the value is the overrun at stake when the
quote may run past the client's figure: `0.5 × min(width, hi − budget)` (even odds of firm or flexible).

## 2. Use in the Clarify Agent

`score(q) += 2 × log2(1 + value / ₹1000)`; the reason line gains "could narrow your quote by about
₹X" or "decides whether it fits the budget". The asking threshold (importance ≥ 3) is unchanged, so
the rupee term only reorders. Prices and reasons never travel in the client's answer link (tested).

While measuring this, one agent change was added for all v2 briefs: a decision the client skipped
is re-asked at half its score, after questions the client has not seen (answerability; without it,
a "skipper" persona received a round of only re-asked questions and stopped answering).

## 3. Evaluation (AgentBench, `npm run agentbench`)

New metric: **quote range left after round 1** = width of the quote range after the first round of
answers ÷ width from the message alone (lower = the questions removed more price uncertainty).

| Split | Policy | Correct | Wrong | False-settled | Questions | Quote-ready | Range left after round 1 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| dev | **v2 + rupee value** | 99.3% | 0 | 0 | 9.9 | 100% | **48.9%** |
| dev | v2 without rupee | 99.3% | 0 | 0 | 10.2 | 100% | 53.4% |
| dev | template order | 98.6% | 2 | 12 | 9.3 | 83.3% | 47.6% |
| held-out | **v2 + rupee value** | 84.3% | 0 | 0 | 9.0 | 40% | **28.0%** |
| held-out | v2 without rupee | 84.3% | 0 | 0 | 9.0 | 40% | 43.7% |
| held-out | template order | 82.4% | 1 | 7 | 8.0 | 40% | 29.7% |

Plainly:
- The rupee term removes more price uncertainty in the first round than v2 without it, with no loss
  in correctness, wrong decisions or quote-readiness on either split.
- On dev, plain template order is about as good on this metric (47.6% vs 48.9%) and still has the
  best area under the correctness curve; v2's advantage over it remains correctness and safety.
- The weight 2 was chosen on dev (best area under curve, then least range left). Held-out results
  for weights 1–3 were printed during that sweep, so held-out is not strictly untouched for this choice.
- Sample rates are ours; with a freelancer's real rates the ordering can change, which is the point.

## 4. Limits

- Sample rates are illustrative, not market data; the UI says "sample rates — set yours".
- Effects are additive with one multiplier (rush); interactions such as "copywriting per page" are
  approximated by flat rates.
- Free-text answers the book cannot read are shown as **check**, never guessed.
- Rates are stored per browser (`localStorage`), per project type, and not carried across project types.

## 5. Code map

`src/engine/pricing/{types,books,quote}.ts` (`buildQuote`, `rupeeValues`, `quoteMessage`),
`brief.ts` (`addRupeeValue`, `logQuote`, `RUPEE_WEIGHT`, `SKIPPED_DISCOUNT`), `edits.ts` (`setRates`),
`src/storage/store.ts` (`loadRates`, `saveRates`), `src/ui/components/QuotePanel.tsx`,
tests in `tests/pricing.test.ts`.
