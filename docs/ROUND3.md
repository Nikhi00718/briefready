# Round 3: three major improvements

Each is a new capability on top of the Round 2 engine, not a visual change. Each lists what it adds,
how it is built on existing modules, and how we will know it works.

**Update (9 Dec, Round 2 submission):** improvement 1 below and the local part of improvement 2 were
built before the Round 2 deadline, so they are part of the Round 2 product. The Round 3 list in the
updated project PDF is now: **(A)** hands-free sending and the encrypted answer relay (the rest of
improvement 2), **(B)** voice notes and screenshots (improvement 3), and **(C)** client pages in
Indian languages (section 4 below).

## 1. Kick-off Pack with client sign-off, and Scope Guard v2 with change orders

**What it adds.** When the brief is ready, the freelancer sends a Kick-off Pack: the agreed brief,
deliverables, terms and scope fence, versioned. The client signs off in one tap (name + timestamp +
hash of the exact version they saw). Later, Scope Guard v2 compares every change request against the
**signed** version, prices new work from the freelancer's own rate card (per page, per feature, per
round), estimates extra days, and drafts a change order the client can approve in one tap. The brief
gains a version history and a diff view.

**Built on.** `deliverables.ts` and `scope.ts` (today's basic Scope Guard), `links.ts` (signed
payloads), `export.ts`. New: version snapshots in `BriefStore`, a rate-card module, SHA-256 content hashes.

**Measure.** In user tests, share of "small change" requests that become a paid change order;
freelancer time from request to reply (< 2 minutes target).

**Status (9 Dec): built early** — sign-off by fingerprint, change orders priced from the rate card,
changes since signed ([SIGNOFF.md](SIGNOFF.md)); extra working days per change order from the day
rate, and version history with a diff view in `BriefStore` ([HISTORY.md](HISTORY.md),
[ADR-0010](adr/0010-change-days-and-version-history.md)). Still to do in Round 3: the user tests above.

**Added after the Round 2 submission:** the Live Rupee Quote ([QUOTE.md](QUOTE.md)) gives the freelancer
the rate card this improvement prices change orders from.

## 2. Hands-free sending: Gmail with passkey approval, an answer relay, and gentle follow-ups

**What it adds.** (a) Send-only Gmail integration: the agent drafts the round's email; every send
needs the freelancer's passkey (WebAuthn) on that exact text, so an edited email needs a new
fingerprint. (b) An optional end-to-end encrypted answer relay, so the client's answers arrive
automatically instead of the client sending back a reply link; the server stores only ciphertext for
14 days. (c) Follow-up nudges: one gentle reminder per round, each approved by the freelancer.
(d) A shared "waiting-on" board across devices (sync through the same encrypted relay).

**Built on.** `agent.ts` (rounds, nonce, revoke), `links.ts` (payload format), `BriefStore`
interface (sync adapter). New: OAuth (Gmail send scope only), WebAuthn, a small relay API.

**Measure.** Answer rate per round and time to answers versus Round 2 links; zero sends without a passkey signature (tested).

**Status (9 Dec):** (c) gentle follow-ups and the local part of (d), a waiting-on board across briefs,
are built ([FOLLOWUPS.md](FOLLOWUPS.md), [ADR-0011](adr/0011-waiting-board-and-followups.md)).
**Round 3, on branch `round3/sending`:** (b) the sealed answer relay and (d) sync across devices are built
([SENDING.md](SENDING.md), [ADR-0015](adr/0015-relay-sync-and-gmail.md)); they need an Upstash store.
**Changed from the plan:** for (a), the passkey approves each exact email, which then opens in the
freelancer's own mail app. Direct Gmail sending is written but not switched on, and not tried against
Google. Answer rate and time to answers are not measured yet.

## 3. Voice notes and chat screenshots as input, with timestamped receipts

**Status (9 Dec, Round 3):** built on branch `round3/voice-screens`. Two changes from the plan below: voice notes go to an
OpenAI-compatible speech API (Groq or OpenAI Whisper) instead of a self-hosted faster-whisper server, and screenshots are
read in the browser instead of on a server, so they never leave the device ([MEDIA.md](MEDIA.md),
[ADR-0014](adr/0014-voice-notes-and-screenshots.md)). MediaBench has 12 synthetic cases; word error rate still needs real
consented recordings. Voice notes stay off until a speech key is set on the hosting.

**What it adds.** Freelancers in India often get requirements as WhatsApp voice notes and
screenshots. Voice notes are transcribed (faster-whisper, Hindi/Hinglish/English) with word
timings, so a receipt can point to "0:42 in the voice note". Screenshots are read with OCR after
faces and phone numbers are blurred (our ConsentGuard redaction tool). Quote Lock is extended to time
spans and image regions: a fact still needs a receipt the freelancer can click and hear or see.

**Built on.** `extract.ts` and Quote Lock (spans become source-typed: text, audio time, image box),
Privacy Shield, the Vagueness Lens (Hinglish entries grow with real data). New: a transcription and
OCR service (server-side, on request only).

**Measure.** Quote precision stays 100% on audio/image receipts; word error rate on a Hinglish test
set; BriefBench extended with 10 voice and 10 screenshot cases.

## 4. Client pages in Indian languages

**Status (9 Dec, Round 3):** built on branch `round3/languages`: six languages, draft translations
pending native review ([LANGUAGES.md](LANGUAGES.md), [ADR-0013](adr/0013-client-pages-in-indian-languages.md)).

**What it adds.** The client answers questions, signs, approves change orders and pays in Hindi, Tamil,
Kannada, Telugu, Marathi or Bengali. Question templates, options and the client-page wording are
translated and reviewed by native speakers; an answer maps back to the same decision and option, so the
freelancer's brief, quote and receipts stay in their language and stay exact. The agreement shows
both language versions; the client signs the version they read, and the fingerprint covers both.

**Built on.** Question templates and options as data (`projects/`), the client pages (`AnswerPage`,
`SignPage`, `InvoicePage`), the link payloads (a language field), Question Critic (per-language rules),
client memory (remember the client's language).

**Measure.** Answer rate and sign-off rate by language versus English-only links; zero mismatches
between language versions of an agreement (tested); native-speaker review of every template.

## Supporting work (needed to prove the above)

- **BriefBench to 40 real, consented requests**, labelled independently by both team members, with
  Cohen's kappa reported per category (protocol from Paska and K C et al.).
- **User tests with at least 5 freelancers**: time from message to questions sent (target < 5 minutes),
  question quality rated on relevancy, clarity and informativeness (the Gricean criteria used by Shen et al.).
- **Known gaps from the Round 2 held-out set**: purpose not detected without "for my …" phrasing,
  "Blinkit-like" apps, and design-quantity wording; fixes will be measured on new held-out cases only.
