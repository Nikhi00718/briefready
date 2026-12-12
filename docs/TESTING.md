# Testing

| Layer | What | Where |
| --- | --- | --- |
| Unit | text spans, Privacy Shield, money/duration parsing, Number Guard, Vagueness Lens, Risk Radar, type detection | `tests/core.test.ts` |
| Behaviour | review of sample messages, Quote Lock invariant, AI proposals through Quote Lock, Question Critic on every template, ranking, the full agent loop (share → link → reply → apply), follow-ups and pruning, forged/expired/revoked replies, stop rules, link codec limits, edits, exports, Scope Guard, chat-export parsing | `tests/brief.test.ts` |
| Security | no raw-HTML APIs in `src/`, hosting headers, masking in exports, corrupt storage, AI endpoint (method, content type, size, rate limit, key never echoed, prompt wraps data) | `tests/security.test.ts` |
| Evaluation | BriefBench: 16 labelled requests (8 dev, 8 held-out) against the Round 1 targets; writes `bench/RESULTS.md` | `tests/briefbench.test.ts` |
| Agent | v2 value model, answer classification (delegated / vague / conflict), standard-term confirmation, repair-first ranking, no repeated wording, Question Critic on generated questions, AgentBench guarantees (no wrong or falsely settled decisions; v2 ≥ v1) | `tests/agent-v2.test.ts` |
| Quote | Price books match templates; quote ranges for samples; receipts; budget fit; once-only rates; answers never widen the range; rupee value per question; prices never in the client link; rates editing, storage and corrupt storage; quote message; AgentBench guarantees for the rupee term | `tests/pricing.test.ts` |
| Sign-off | SHA-256 against Node crypto; Indian rupee formatting; deterministic agreement text with receipts, price, exclusions, open decisions, masking; sign flow; edited-link refusal; forged, other-text, withdrawn, expired, other-brief and repeated replies refused; change requests; new version withdraws the old; changes since signed; change orders priced from rates, approved into brief and quote, edited, declined, withdrawn; fixed budget read from the message; extra days from the day rate (own rate, half days, edits, set by you, in the signed text, older orders unchanged) | `tests/signoff.test.ts` |
| Languages | For each of 6 catalogs: every key with the same placeholders; every client-visible phrase covered, keeping {quote}; question links translated with the English option coming back and the same brief as in English; agreement, change order, delivery and invoice keep every number line for line with nothing translatable left in English; an agreement built from answers translated with its receipts; one fingerprint over both versions and tampering refused; version history still finds the signed version; invoice checks pass | `tests/languages.test.ts` |
| Voice notes and screenshots | Timed words and boxed lines keep exact offsets; a quote maps back to seconds or boxes; a full review of a voice note with every confirmed item leading to a time; control characters cannot shift offsets; project-type change keeps sources; transcription endpoint (off without key, method, content type, size, rate limit, provider errors hidden, reply validated); OCR files self-hosted and the reader pointed at them | `tests/media.test.ts` |
| Media evaluation | MediaBench: 12 synthetic cases (6 voice, 6 screenshots); quote precision, number fidelity, receipt trace, gap recall, false flags; writes `bench/MEDIA_RESULTS.md` | `tests/mediabench.test.ts` |
| Sending | Mailbox keys per brief; only the key opens a message, only in its mailbox, tampering refused; links carry the mailbox and keep their fingerprint check; relay server off without storage, sealed-only, size, mailbox cap, 14-day expiry, rate limit; sync seal/open, merge (later edit wins, deletions, revival, settings), version conflicts, size, expiry; Upstash commands; store deletion records; passkey approval (ES256, RS256) refused for edited text, other recipient, other site or relying party, no user verification, other passkey, forged signature; no Gmail call without a valid approval; MIME UTF-8 and header injection; sent-email record; Gmail endpoint (no secret exposed, redirect and input checks, only access token returned, scope required, errors hidden, rate limit) | `tests/sending.test.ts` |
| Client memory | Name matching (honorifics, case, "ji"); no profile for a first or unnamed client; only confirmed terms remembered, with receipts; project facts not carried; other clients ignored; proposals added once, as assumptions, and named "as on our earlier project" without the earlier title; "same as last time?" confirm question and its answer replacing the proposal; message settles first; payment history and overdue invoices | `tests/clients.test.ts` |
| Follow-ups | Answers wait 2 days then one reminder with the live round's link; one per item; expired link not nudged; sign-off reminder after 3 days and gone once signed; change-order reminder with price and days; withdrawn request leaves the board; delivery; invoice from 2 days before due, weekly, late wording, gone when paid; board order across briefs | `tests/followups.test.ts` |
| History | First version; unchanged saves ignored; quick edits merged; undo drops a version; a sent version is never merged and is marked signed by fingerprint; 20-version cap keeping first and sent; change labels; line diff; store records, deletes with the brief and on wipe, ignores damaged data | `tests/history.test.ts` |
| Invoice | Payee checks (UPI ID, Udyam, GSTIN); delivery note and acceptance; billable lines from signed price and change orders; advance, GST, 45-day cap, due date from acceptance; range needs an amount; UPI link; client link fingerprint, amount and UPI ID checks; late days and MSMED interest; reminders; evidence pack | `tests/invoice.test.ts` |
| Agent evaluation | AgentBench: 12 messages, 17 simulated personas (dev + held-out), 4 policies; writes `bench/AGENT_RESULTS.md` | `tests/agentbench.test.ts`, `tests/agentbench.ts` |
| End to end | Manual browser run on the live site: bakery sample → share → client page → answers → reply link → apply; injection sample; mobile width; console free of CSP errors | recorded in the handoff notes |
| Round 3 live check (12 Dec) | On the live site: question link → client answers → sealed relay → review → apply (Upstash); sync to a cleared browser; sample screenshot read and outlined under the live headers. Voice: a computer-generated English clip sent to the live endpoint (Groq), correct words and timings in WAV and Opus; the same clip through the built page run locally against the live API, with playback from a receipt. Not checked: real Hinglish recordings, a real passkey prompt, real phones | recorded in the handoff notes |

Commands:

```powershell
npm test
```

```powershell
npm run bench
```

Bugs found by tests and fixed during Round 2 (each now has a regression test):
- "around" parsed as "a round" (word number without a word boundary) — found by the BriefBench held-out run.
- "2-3 options" parsed as a date; "a 5 pages" parsed as 1 page; sentences split inside "smilecare.in".
- "a portfolio website" produced a gallery feature; "maybe a blog if possible" confirmed the blog — found on the live site.
- The purpose question was not asked first when missing — found by the ranking test.
