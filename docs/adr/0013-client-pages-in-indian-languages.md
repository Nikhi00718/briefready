# ADR-0013: Client pages in Indian languages; English stays the record, one fingerprint covers both

- Status: accepted (2026-12-09)

## Context

Round 3 improvement 3 (as submitted in Round 2): the client answers, signs, approves and pays in their
language. Many small-business clients in India read Hindi or a regional language more easily than
English. BriefReady's guarantees depend on exact text:
- receipts in the client's words;
- deterministic agreement text;
- a fingerprint the client signs.

## Decision

1. **English is the data; the translation is a view.** Question links carry the English question and options plus a translation (`tl`, `ol`). The reply carries the English option.
2. **Documents become bilingual.** They are translated line by line from keyed templates. Values that are the client's words, names, numbers, amounts, dates and identifiers are copied unchanged; an unknown line stays English. The sent text is the English, a marker line, then the translation, and the fingerprint is taken over the whole. `enHash` keeps the English fingerprint for version history.
3. **Catalogs are data modules,** loaded on demand: one key set (`en.ts`) and one phrase list generated from the templates and lexicons. Tests enforce coverage and placeholders for every language.
4. **Six languages first,** all drafts until native review: Hindi, Tamil, Kannada, Telugu, Marathi, Bengali.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Machine translation at send time (an API) | Sends client data to a third party; output changes between calls, which breaks deterministic fingerprints; needs a key and network |
| Translate only the UI, keep documents in English | The client would sign a text they may not fully read; the whole point is informed approval |
| Sign only the translated text | The freelancer's record, history and change detection work on the English; two independent signatures add confusion |
| Bring answers back in the client's language | The brief and quote would need language-aware rules everywhere; mapping to the English option is exact and simple |

## Consequences

- **What it gives.** A client can read, approve and pay in their language, with the same proofs as in English.
- **Measuring it.** Answer and sign-off rates can be compared by language, from the trace and the agreements.
- **Before relying on it.** The translations are drafts, and their quality needs a native reviewer.
