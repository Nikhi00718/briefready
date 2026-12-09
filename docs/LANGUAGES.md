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
  words, but the rules engine reads English and Hinglish best, so the freelancer may need to read it.
- **Freelancer's side:** the freelancer's own screens stay in English.

## Code map

- `src/engine/i18n/index.ts`: catalog loading, `translateQuestion`, `translateOption`, `localizeQuestions`, `translateDoc`, `composeBilingual`, `splitBilingual`, `mismatches`.
- `src/engine/i18n/en.ts`: the English source of every key.
- `src/engine/i18n/{hi,ta,kn,te,mr,bn}.ts`: one catalog per language.
- `src/engine/i18n/phrases.ts`: every phrase a client can see, used by the coverage test.
- `src/ui/lang.tsx`: the picker and the client-page hook.
- Tests: `tests/languages.test.ts`, 9 checks × 6 languages.
