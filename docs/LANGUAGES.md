# Indian languages

Two separate things: **reading** what clients write (first section), and **client pages** in their language
(the rest of this page).

## Reading Tanglish, Kanglish, Tenglish and the others

Clients mix English with their own language: "Blog vendam, budget 25 aayiram, rendu vaarathukulla venum".
The rules read these mixes, typed in English letters or in the language's own script: **Hindi, Tamil,
Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati and Punjabi**.

- **What is read:** want and don't want, for whose business, amounts and number words, weeks, days and
  months, "up to", "quickly". Feature words are mostly English in these chats and were read already.
- **Receipts stay in the client's words:** `Budget: 25 aayiram`, `Deadline: Rendu vaarathukulla`.
- **The language decides the meaning.** "COD venam" means *no COD* in Tamil and *COD wanted* in Malayalam.
  The same spelling, so the message's language is worked out first.
- The review page says which mix it found and offers to send the client pages in that language (not yet for
  Malayalam, Gujarati and Punjabi, which have no client pages).
- **AI second read, voice notes, screenshots:** the AI is told to read all nine and to quote them untouched;
  the speech service is shown mixed sentences as a style; a screenshot can be read in English plus any one of
  the nine scripts (the data file is fetched only when chosen).

**Measured** ([bench/LANG_RESULTS.md](../bench/LANG_RESULTS.md), rules only, no AI):

| | Decisions understood | Ruled-out features wrongly confirmed |
| --- | --- | --- |
| Before these rules, 21 messages | 38.5% | 11 of 13 |
| 18 new messages, **first run, never seen** | **87.3%** | 1 of 12 ("COD venam") |
| All 39 after fixing what they showed | 99.3% | 0 of 25 |

No open decision was wrongly settled in any run after the first rules were finished. The 87.3% is the number
to trust for new messages. **All 39 were written by the team**, not collected from clients, and neither the
word lists nor the messages have been checked by native speakers yet. Full sentences with no English in them
are read only in part; the AI second read helps there.

Code: `src/engine/lexicon/indic.ts` (words, language detection), `negation.ts`, `numbers.ts`, `extract.ts`.
Tests: `tests/langbench.test.ts`, `tests/reading.test.ts`.

# Client pages in Indian languages

**What it does.** The freelancer works in English. The client reads and answers in Hindi, Tamil,
Kannada, Telugu, Marathi or Bengali: questions, agreements, change orders, delivery notes and invoices.
The freelancer picks the client's language once per brief:
- in the Questions, Brief or Payment tab;
- or with one tap on the "Returning client" card, which remembers it.

What goes to the client in their language:
- **The question link and its WhatsApp message.** The client reads each question and taps an option
  in their language. The reply carries the **English option**, so the brief, the quote and every
  receipt stay exactly as they would be in English. Anything the client types under "Other" is kept
  in their own words.
- **Agreements, change orders, delivery notes and invoices.** These are sent as the English text
  followed by its translation, line by line. The client page shows their language first, with a
  "Show in English" switch and the English version below. **One SHA-256 fingerprint covers both
  versions**, so the client signs exactly what they read, and editing either version breaks the
  link.
- **Messages.** WhatsApp invitations, the question message, reminders and payment reminders.
- **The client pages themselves.** Buttons, notes and errors.

## Rules

| Rule | Why |
| --- | --- |
| What comes back is the English option | The freelancer's brief, quote, receipts and the agent's logic stay exact; a translation can never change a decision |
| Documents are translated line by line from fixed sentence templates; numbers, amounts, dates, fingerprints, UPI IDs and Udyam numbers are copied unchanged | Every line keeps its meaning, and a test checks that no number was dropped or changed (`mismatches`) |
| The client's own words, names and the project title are never translated | They are the receipts; changing them would break "no fact without the client's words" |
| A line the catalog does not know stays in English | Never guess a translation; a test checks that nothing translatable is left in English |
| Catalogs load only when a link in that language is opened | Each language is about 13 kB gzipped; the main bundle stays under 500 kB |

## Translation status

All six catalogs are **drafts**, written in plain spoken style. They keep the loanwords people
actually use for this work (website, app, UPI, invoice) in each script. **A native speaker should
review each one** before the status is changed to `reviewed`; the freelancer sees "Draft translation,
pending a native speaker's review" next to the language picker.

The tests check every catalog for:
- every key and every client-visible phrase;
- the same placeholders as the English;
- {quote} kept where the English has it.

They cannot judge the quality of the language itself. That is what the review is for.

## Limits

- **Legal standing:** the app does not decide which version prevails if the two ever differ in
  meaning. Both are part of what the client signs. For contracts that matter, have the translation
  reviewed.
- **Free text:** what the client types under "Other" comes back in their script. It is kept as their
  words, and amounts, dates and simple wants in the nine mixes above are read; longer sentences the freelancer reads.
- **Freelancer's side:** the freelancer's own screens stay in English.

## Code map

- `src/engine/i18n/index.ts`: catalog loading, `translateQuestion`, `translateOption`, `localizeQuestions`, `translateDoc`, `composeBilingual`, `splitBilingual`, `mismatches`.
- `src/engine/i18n/en.ts`: the English source of every key.
- `src/engine/i18n/{hi,ta,kn,te,mr,bn}.ts`: one catalog per language.
- `src/engine/i18n/phrases.ts`: every phrase a client can see, used by the coverage test.
- `src/ui/lang.tsx`: the picker and the client-page hook.
- Tests: `tests/languages.test.ts`, 9 checks × 6 languages.
