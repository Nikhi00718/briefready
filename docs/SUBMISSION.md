# CodeAstra India 2026 — Round 2 submission (Team Picka)

Team leader: Nikhil V · Member: Vaishnavi D N S · Product: **BriefReady**

## Links

| Item | Link |
| --- | --- |
| Working project | https://briefready-bice.vercel.app |
| Source code | https://github.com/Nikhi00718/briefready |
| Updated project PDF | `BriefReady_TeamPicka_Round2.pdf` (in the repo under `docs/`) |

Both links open without sign-in. Briefs are stored in the visitor's own browser, so each judge starts with
an empty board and the one-click examples.

**Two-minute path for judges:**
1. Open the link, click *Bakery website*, then *Review message*. Look at Confirmed / Unclear / Missing and the highlighted message.
2. *Questions* → *Share 5 questions* → *Preview client page*. Tap the answers, then *Prepare my answers*.
3. Open the reply link → *Apply to the brief*. Readiness goes from 3/14 to 8/15.
4. Open the *Quote* tab: ₹18k – ₹70.2k from the message, ₹28.5k – ₹44k after the answers.
5. *Export* → *Copy*.

**Five more minutes (the rest of the job):**
1. Start from the sample *A clear request*.
2. *Brief* → *Send for client sign-off* → *Preview client page* → sign → open the reply link → *Record signature*.
3. *Scope changes* → paste "Can you also add 2 more pages and an online store? Small change only." → *Make a change order* (₹16,000, +4 working days).
4. *Payment*: tick the delivered items, then create the invoice. The client page shows *Pay with UPI* and a QR code.
5. Start another brief with the same client name to see **client memory**.

## 1. List of completed features

Central workflow (the scored part):
1. Paste a vague request (or a WhatsApp chat export) → draft brief in under a second, in the browser.
2. **Confirmed requirements**, each with the client's exact words as a receipt (**Quote Lock**).
3. **Unclear wording** with what each phrase could mean (**Vagueness Lens**, English + Hinglish).
4. **Missing decisions** from a per-project-type checklist (**Gap Map**: website, app, design, custom; 12–15 decisions each, including payment terms and "when it counts as done").
5. **Original request quoted** in the brief, with highlights linking each phrase to its item.
6. **Deliverables checklist**, one action per line, each traced to a quote or an answer.
7. **Questions for the client**: one plain question per open decision, quoting the client's words, with tap options, "Not sure" and "Other"; at most 5 per round.
8. **Edit everything**: items, questions, deliverables, scope fence, title, notes, and the whole document as free text.
9. **Copy and export**: Markdown, plain text, WhatsApp text, `.md` download, print to PDF; personal details masked by default.

Agent features:

10. **Clarify Agent v2** rounds: approve → share a one-tap answer link (no login) → client answers → reply link applied → follow-up decisions added or pruned → next round.
    - Max 5 questions × 3 rounds, Stop/Resume.
    - Answers are **classified before they are applied**: clear, "not sure" (the agent proposes a standard term instead), vague, or contradicting the message. Conflicts and vague answers get repair questions first.
    - Stops at **quote-ready**, never repeats a question's wording, and explains why each question ranks where it does.
11. **AgentBench**: 12 messages and 17 simulated clients with hidden true answers, dev + held-out (`npm run agentbench`).
    - Wrong decisions: 3 → 0.
    - "Not sure" recorded as decided: 19 → 0.
    - Quote-ready: 70.6% → 82.4%.
12. **Question Critic** (jargon, double questions, length, leading wording) and **Number Guard** (numbers must match their quote).

Pricing, agreement and payment:

13. **Live Rupee Quote** from the freelancer's own rates.
    - A range while decisions are open, narrowing with each answer.
    - Budget fit (fits / may exceed / over).
    - Questions ranked by the rupees their answer removes from the range (expected value of perfect information).
    - A quote message to copy or send on WhatsApp.
14. **Client sign-off**: the client signs the exact agreement text in one tap.
    - The text's SHA-256 fingerprint must match on the way back.
    - One-time code, 14-day expiry and withdraw.
    - "Changes since signed" is listed.
15. **Change orders**: Scope Guard finds new work in a later "small change" message and prices it from the rate card.
    - **Extra working days** come from the freelancer's day rate.
    - The client approves price and time in one tap.
    - The work joins the brief and the quote.
16. **Version history** of the agreement text, with the signed version marked and a line diff.
17. **Delivery to payment**:
    - the client accepts the delivery list;
    - the invoice is built from approved records (signed price + change orders − advance, + GST);
    - the client invoice page has a **UPI pay link and QR code**;
    - **MSMED Act** terms for Udyam-registered freelancers: 45-day cap, days late and an interest estimate;
    - an evidence pack.
18. **Waiting-on board** across briefs: answers, signatures, change orders, delivery, payment. One gentle reminder per item after a few quiet days, with the same link, sent by the freelancer.
19. **Client memory**: a returning client is recognised from earlier briefs.
    - It shows what they confirmed before (payment terms, rounds of changes, content…) with receipts, and how they paid.
    - Remembered terms become proposals, asked as "Last time we agreed … Same for this project?" in one tap.

Trust features:

20. **Privacy Shield**: phones, emails, UPI IDs, links and ID numbers masked in exports and before AI.
21. **Prompt-injection guard**: instruction-like text is treated as data, struck through and reported.
22. **Link security** for answer, reply, sign-off and invoice links: URL fragment only, caps, strict validation, nonce, expiry, fingerprints.
23. **Agent Trace**, **Decision Log**, **Risk Radar** ("unlimited revisions", "pay after launch"), **"What I understood"** message, **Build Handoff** export.
24. **Optional AI second read** (Gemini / Anthropic / OpenAI-compatible via server env); every proposal passes Quote Lock. Off on the public demo (no key), and the UI says so.
25. Installable web app that works offline after the first visit; responsive down to phone width.

**Quality evidence:**
- 237 automated tests (unit, behaviour, security, BriefBench, AgentBench).
- BriefBench: quote precision 100%, number fidelity 100%, gap recall 93.7% (88.2% held-out), false flags 3.2%.
- No console or CSP errors on the live site.

## 2. Technology and implementation details

- **Language and frameworks**: TypeScript (strict), React 19, Vite 8; Vitest for tests; GitHub Actions CI (typecheck, tests, build, `npm audit`).
  - Runtime libraries: react, react-dom, a font package, and `qrcode-generator` (MIT, loaded only on the invoice page).
- **Architecture**: a pure TypeScript domain engine (`src/engine`, no DOM or network) is the product.
  - The React UI calls only the engine's public API, and storage sits behind a `BriefStore` interface. Dependencies point inward.
  - The AI is a provider-agnostic server handler.
  - Details: `docs/ARCHITECTURE.md`, ADRs 0001–0012.
- **Engine pipeline**: clean input → Privacy Shield → project-type detection → Vagueness Lens + Risk Radar → rule extraction with exact character spans → Gap Map slot states → question drafting, valuation and ranking → deliverables and scope fence → trace.
- **Question value (agent v2)**: impact × expected information gain × follow-ups, plus 2·log₂(1 + rupees/1000).
  - The rupees are the expected narrowing of the quote range by the answer.
  - Answers are classified before they are applied.
  - Details: `docs/AGENT.md`, `docs/QUOTE.md`.
- **Links**: JSON → deflate-raw → base64url in the URL fragment (`#/a/`, `#/r/`, `#/s/`, `#/k/`, `#/i/`), with size caps and field-level validation.
  - Sign-off and invoice texts carry a SHA-256 fingerprint (a FIPS 180-4 implementation, tested against Node's crypto).
- **Payment**: the standard `upi://pay` deep link and QR; no gateway, and no money through our code.
- **Hosting and security**: Vercel static hosting + one Node function.
  - CSP `script-src 'self'` and `style-src 'self'`, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, HSTS.
  - No `innerHTML` anywhere (tested).
  - AI endpoint: POST/JSON only, size cap, rate limit, timeout; the key stays on the server.
  - Threat model T1–T20: `docs/SECURITY.md`.
- **Research basis**: fourteen papers read in full, with design decisions recorded (`docs/research/`).

## 3. Changes made to the original plan

Summary (full table with reasons in `docs/CHANGES.md`, rows 1–24):
1. **Engine:** moved from a Python server to TypeScript in the browser. There is no server to fail during judging, and it is private by default.
2. **AI:** rules first, AI optional and gated. The literature shows LLM citations and "missing info" lists are unreliable.
3. **Question ranking:** made exact (expected information gain). Agent v2 adds answer understanding, the rupee value of each question and AgentBench.
4. **Question Critic, basic Scope Guard, Risk Radar and Build Handoff:** pulled forward into Round 2.
5. **Answer and sign-off links:** they carry the data in the URL fragment instead of a server database.
6. **Round 3 improvement 1 built early:** sign-off by fingerprint, change orders priced from the rate card with extra days, version history.
7. **Round 3 improvement 2, the local part, built early:** one reminder per item and a waiting-on board. Gmail sending and the encrypted relay stay in Round 3.
8. **Added:** the Live Rupee Quote, delivery → UPI invoice with MSMED Act terms, client memory, WhatsApp chat import, the "what I understood" message and offline install.
9. **Voice notes and screenshots:** still Round 3.

## 4. Three major improvements for Round 3

(Details in the PDF and `docs/ROUND3.md`.)
1. **Hands-free sending and an answer relay**:
   - send-only Gmail where every email needs the freelancer's passkey on that exact text;
   - an end-to-end encrypted relay, so answers, signatures and acceptances arrive automatically;
   - the waiting board and client memory synced across devices.
2. **Voice notes and chat screenshots as input**: Hinglish transcription with timestamped receipts ("0:42 in the voice note") and OCR with face and phone redaction. Quote Lock's "no receipt, no fact" rule is kept for audio and images.
3. **Client pages in Indian languages**: the client answers, signs, approves and pays in Hindi, Tamil, Kannada, Telugu, Marathi or Bengali. Answers map back to the same decisions, and the agreement shows both languages; the client signs the version they read.
