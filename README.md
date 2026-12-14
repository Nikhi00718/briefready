# BriefReady

**Every requirement needs a receipt.** BriefReady turns a vague client message ("need a modern
website for my bakery, quickly, budget around ₹25k") into a draft brief you can trust:

- **Confirmed requirements** — each with the client's exact words as its receipt (Quote Lock)
- **Unclear wording** — "quickly", "modern", "around ₹25k", "jaldi", "like Amazon", with what each could mean
- **Missing decisions** — what this kind of project needs but the client never said (Gap Map)
- **The original request, quoted**, a **deliverables checklist** with sources, and **"not included unless agreed"**
- **The questions to ask** — ranked, plain, tap-to-answer, sent only after your OK (Clarify Agent)

Then the client answers through a one-tap link (no login), and the brief updates itself. Everything
is editable and can be copied as Markdown, plain text or WhatsApp text, downloaded or printed.

**Live:** https://briefready-bice.vercel.app · **Team Picka** (Nikhil V, Vaishnavi D N S) · CodeAstra India 2026, Round 3

> AI reads · code verifies · people decide

![The landing page](docs/screens/landing.jpg)

![A Tanglish message reviewed in BriefReady](docs/screens/r3/02-tanglish.jpg)

**Round 3:** [project PDF](docs/BriefReady_TeamPicka_Round3.pdf) · [every submission item](docs/SUBMISSION.md) · [what changed from the plan](docs/CHANGES.md)

## Try it in one minute

No account, no sign-in. **Open the demo workspace** loads three sample jobs at different stages, or:

1. **Start brief**, then click **Tanglish website** (or **Bakery website**), then **Review message**: confirmed, unclear, missing, and what the client does not want.
2. **Send client pages in தமிழ்**, then **Questions** → **Share** → **Preview client page**.
3. Answer as the client → **Send my answers**. Back on the brief, **Replies arrived** → **Review** → **Apply**.
4. On a new brief, **More** → **Sample screenshot**, then **See it on screenshot 1** on any requirement.

Other examples: Hinglish app, logo + posts with "unlimited revisions", a clear request, a prompt-injection
test and a WhatsApp chat export.

## Features

| Feature | What it does |
| --- | --- |
| **Replies by themselves** (Round 3) | The client's answers, signatures and approvals arrive encrypted and wait for your review |
| **Sync** (Round 3) | The same briefs, waiting board and client memory on phone and laptop, encrypted before upload |
| **Voice notes and screenshots** (Round 3) | Receipts you can play or see; screenshots read on the device; a tool to cover faces and names |
| **Six client languages, nine read** (Round 3) | Client pages in Hindi, Tamil, Kannada, Telugu, Marathi, Bengali; reads Tanglish, Kanglish, Hinglish and six more mixes |
| **"The client does not want"** (Round 3) | "No blog please" and "blog vendam" are kept out of the work and listed as not included |
| **Passkey approval** (Round 3) | Your fingerprint, face or PIN approves the exact text of every email |
| Quote Lock | Every confirmed item is created from an exact span of the message; AI proposals whose quote is not in the message are blocked |
| Number Guard | Numbers in a label must match the quote; "around ₹25k" can never become "₹25,000 fixed" |
| Vagueness Lens | High-precision vague-word dictionary (English + Hinglish) with readings; numbers cancel vagueness |
| Risk Radar | Flags "unlimited revisions", "until satisfied", "free support forever", "pay after launch" with a safer term |
| Gap Map | Per-project-type decision checklist (website, app, design, custom) — finds what was never said |
| Kick-off readiness + quote readiness | Settled/total decisions; which open decisions still change the price |
| **Delivery to payment** | The client accepts delivery in one tap; the invoice bills exactly what they approved (signed price + change orders − advance), paid by UPI with one tap or a QR code; with a Udyam number it states MSMED Act terms, estimates late interest and drafts reminders; an evidence pack collects every fingerprinted approval |
| **Client sign-off + change orders** | The client signs the exact agreement in one tap (name, time, SHA-256 fingerprint of the text); later "small changes" become change orders priced from your rates and approved the same way; edits after signing are shown as changes since signed |
| **Live Rupee Quote** | A price range from your own rates from the first message; each open decision shows how many rupees it can move; the range narrows as the client answers; budget fit; a ready quote message with receipts |
| Clarify Agent | Ranks questions by impact × expected information gain, top 5 per round, max 3 rounds, Stop button, never re-asks |
| Question Critic | Warns about jargon, double questions, length, leading wording, asking the client for solutions |
| One-tap answer links | Client answers without login; data travels in the URL fragment; nonce, 14-day expiry, revoke |
| Decision Log + follow-ups | Answers become confirmed items with receipts, add follow-up decisions or prune unneeded ones |
| Privacy Shield | Masks phones, emails, UPI IDs, links and ID numbers in exports and before any AI call |
| Prompt-injection guard | Instruction-like text is treated as data, struck through and reported |
| Editing and export | Edit/add/remove items, questions, deliverables and scope; Markdown / plain / WhatsApp copy, `.md`, print-to-PDF, free-text document editing |
| Scope Guard (basic) | Paste a later "small change" message; new work vs already agreed, with a drafted reply |
| "What I understood" + Build Handoff | Client confirmation message; checklist for builders or AI coding tools |
| WhatsApp chat import | Paste an exported chat; timestamps removed, keep only the client's lines |
| Agent Trace | Every step in plain words |
| Optional AI second read | Gemini / Anthropic / OpenAI-compatible behind one env var; proposals pass Quote Lock |
| Works offline | Engine runs in the browser; after the first visit the site opens and reviews text without a network |

## Live Rupee Quote

Paste the bakery message and BriefReady says **₹18k – ₹70.2k, may exceed the budget "around ₹25k"**,
and that the number of pages can move the quote by about ₹16.8k. The agent asks the questions worth the
most rupees first; after one round of answers the range is **₹28.5k – ₹44k**, and with a fixed ₹25k budget
it is **over the budget**: you learn that before you quote, not after you build. Set your own rates once;
every line shows the client's words behind it. Design and evaluation: [docs/QUOTE.md](docs/QUOTE.md) ·
[ADR-0007](docs/adr/0007-live-rupee-quote.md).

## Client pages in Indian languages

Pick the client's language once (Hindi, Tamil, Kannada, Telugu, Marathi or Bengali). They read the
questions, the agreement, change orders, the delivery note and the invoice in their language, with the
English alongside; their answers come back in English, so your brief and quote stay exact. One
fingerprint covers both versions, so they sign exactly what they read. Draft translations, pending
native review. Details: [docs/LANGUAGES.md](docs/LANGUAGES.md) · [ADR-0013](docs/adr/0013-client-pages-in-indian-languages.md).

## Replies that come back by themselves, sync, and email

With the answer relay on, the client's answers and signatures arrive in BriefReady without them sending
anything back: sealed in their browser, opened only by yours, and applied only when you review them. Turn
on sync to use the same briefs on your phone and laptop. For email, your
passkey approves the exact text, then it opens in your own mail app to send. Details: [docs/SENDING.md](docs/SENDING.md) ·
[ADR-0015](docs/adr/0015-relay-sync-and-gmail.md).

## Voice notes and screenshots

Add the client's WhatsApp voice notes and screenshots next to (or instead of) typed text. Voice notes are
transcribed with word timings; screenshots are read in your browser, with phone numbers, emails and UPI
IDs covered before the image is kept. A requirement from a voice note plays the moment the client said
it; one from a screenshot shows where it is on the image. Voice notes run through Groq on the live site.
Details: [docs/MEDIA.md](docs/MEDIA.md) · [ADR-0014](docs/adr/0014-voice-notes-and-screenshots.md).

## Client memory

Name the client, and a returning client is recognised from your earlier briefs: what they agreed
before (payment terms, rounds of changes, who writes the text…) with the receipt, and how they paid.
One click proposes those terms; the agent then asks "Last time we agreed "50% advance". Same for this
project?" in one tap. Nothing new is stored: it is worked out from the briefs in your browser.
Details: [docs/CLIENTS.md](docs/CLIENTS.md) · [ADR-0012](docs/adr/0012-client-memory.md).

## Waiting on clients

The **My briefs** page lists everything your clients owe you: answers, a signature, a change-order approval,
delivery acceptance, payment. After a few quiet days, **Draft a reminder** writes one polite message
with the same link ("Just checking in on the 5 quick questions… 'Not sure' is a fine answer"). You send
it yourself; one reminder per item, weekly for an unpaid invoice. Details: [docs/FOLLOWUPS.md](docs/FOLLOWUPS.md) ·
[ADR-0011](docs/adr/0011-waiting-board-and-followups.md).

## From delivery to payment

Tick what you delivered and the client accepts it in one tap. The invoice is built from what they
signed: ₹25,500 agreed + ₹16,000 change order − ₹12,750 advance = **₹28,750**, due 15 days from acceptance.
They open the invoice link and tap **Pay ₹28,750 with UPI** (or scan the QR code); the money goes straight
to your UPI ID. Registered on Udyam? The invoice states your MSMED Act rights (payment within 45 days;
after that, interest at three times the RBI bank rate), and if they pay late the app counts the days,
estimates the interest, drafts the reminder, and exports an evidence pack with every fingerprinted approval.
Details: [docs/INVOICE.md](docs/INVOICE.md) · [ADR-0009](docs/adr/0009-invoice-upi-msmed.md).

## Client sign-off and change orders

Send the agreement; the client reads the exact text and signs by name, with no sign-in. Their reply
carries the text's SHA-256 fingerprint, so a signature always names the version they saw. When they
later write "can you also add 2 more pages and an online store? small change only", Scope Guard prices
the new work from your rates (₹4,000 + ₹12,000) and your day rate (about 4 more working days), the client
approves change order 1 in one tap, and the quote shows it now runs past their "₹40,000 fixed" budget.
The History tab keeps every version of the agreement text and shows what changed since they signed. Not a certified e-signature; a shared record
of who approved which text, and when. Details: [docs/SIGNOFF.md](docs/SIGNOFF.md) · [docs/HISTORY.md](docs/HISTORY.md) · [ADR-0008](docs/adr/0008-signoff-and-change-orders.md) · [ADR-0010](docs/adr/0010-change-days-and-version-history.md).

## Clarify Agent v2

The question agent was rebuilt after a second literature review (eight papers on clarifying-question
agents, read in full) and is measured on **AgentBench**, a set of simulated clients with hidden true
answers (clear, unsure, vague, contradicting, skipping). v2 ranks questions by the value of the answer,
treats "Not sure" as a request to propose (never as a decision), catches answers that contradict the
message, proposes your standard terms for low-impact decisions, never repeats a question word for word,
and stops once the quote can be written. Result on dev / held-out personas: wrong decisions 2 → 0 and
1 → 0, "not sure" recorded as decided 12 → 0 and 7 → 0, at about the same number of questions.
Design, results and limits: [docs/AGENT.md](docs/AGENT.md) · [ADR-0006](docs/adr/0006-clarify-agent-v2.md).

```powershell
npm run agentbench
```

## How it is built

```
src/engine/   pure TypeScript domain engine (no DOM, no network) — the product
src/ui/       React UI (pages + components) that calls only the engine's public API
src/storage/  BriefStore interface + localStorage adapter
src/ai/       client for the optional AI second read
server/       handlers for the AI read, speech, the sealed relay and sync (Web Request → Response)
api/          Vercel function wrappers
tests/        461 tests, including the four benchmarks (Vitest)
bench/        BriefBench, LangBench, MediaBench and AgentBench cases and the latest results
docs/         spec, architecture, ADRs, security, research notes, submission answers
```

Stack: TypeScript, React 19, Vite 8, Vitest, Vercel (static + functions), Upstash Redis (sealed data only), Groq (speech, optional AI read). Runtime libraries: React, a QR encoder and Tesseract.js, the last two loaded only when used.
Design and reasons: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [ADRs](docs/adr).

## Research behind the design

Fourteen papers were read in full; each note ends with the design decisions taken from it:
[docs/research/README.md](docs/research/README.md). Highlights: dictionary checks only for
high-precision vagueness categories (Femmer et al., JSS 2017); missing information from a domain
checklist, not a model (K C et al., RE 2025); questions ranked by expected information gain
(Kobalczyk et al., ICLR 2025); facts extracted with their evidence and gated (Gao et al., EMNLP 2023).

## Quality

```powershell
npm ci
```

```powershell
npm test
```

```powershell
npm run bench
```

BriefBench (30 labelled requests): quote precision and number fidelity 100%, gap recall 95.1%, false flags
1.6% ([results](bench/RESULTS.md)). LangBench (39 messages in nine language mixes): 87.3% of stated decisions
understood on 18 unseen messages, first run ([results](bench/LANG_RESULTS.md)). The messages were written by
the team; the limitations are in each file. Security controls and tests: [docs/SECURITY.md](docs/SECURITY.md).

## Run locally

```powershell
npm ci; npm run dev
```

Optional AI second read (server-side only): set `BRIEFREADY_AI_KEY` and optionally
`BRIEFREADY_AI_PROVIDER` (`gemini` | `anthropic` | `openai`), `BRIEFREADY_AI_MODEL`,
`BRIEFREADY_AI_BASE_URL` (for OpenAI-compatible servers such as Ollama). Without a key the
product works fully with the rules engine. Voice notes: `BRIEFREADY_STT_KEY` (a Groq key also runs the AI
second read). Relay and sync: `KV_REST_API_URL` and `KV_REST_API_TOKEN`; in development they use memory.

## Documentation

- [docs/SUBMISSION.md](docs/SUBMISSION.md) — Round 2 submission answers (features, technology, changes, Round 3)
- [docs/SPEC.md](docs/SPEC.md) — requirements with IDs · [docs/TRACEABILITY.md](docs/TRACEABILITY.md) — requirement → code → test
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/adr/](docs/adr) · [docs/SECURITY.md](docs/SECURITY.md) · [docs/TESTING.md](docs/TESTING.md)
- [docs/CHANGES.md](docs/CHANGES.md) — changes from the Round 1 plan · [docs/ROUND3.md](docs/ROUND3.md) — next improvements
- [CONTRIBUTING.md](CONTRIBUTING.md) — how to add a project type, a phrase or a provider

## Limits

BriefReady can't read the client's mind; it shows what wasn't said. Scope Guard flags, it doesn't
judge. A brief marked "agreed" is a record, not a contract. Briefs live in one browser until Round 3 adds sync.
