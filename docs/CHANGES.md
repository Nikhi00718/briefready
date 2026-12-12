# Changes from the Round 1 plan

Round 1 planned BriefReady as "AI reads, code verifies, people decide". Round 2 keeps that idea and
every named improvement, but changes how parts are built, based on the literature review
([research/README.md](research/README.md)) and on what judges need: a public link that works without help.

| # | Round 1 plan | Round 2 build | Why |
| --- | --- | --- | --- |
| 1 | Python FastAPI backend runs the rule engine | The engine is TypeScript and runs in the browser; the only server code is an optional AI function ([ADR-0001](adr/0001-engine-in-the-browser.md)) | No cold starts or server outage for judges; the client's message never leaves the device by default; one implementation, testable in Node |
| 2 | Gemini reads the message first, Quote Lock verifies | Rules read first and alone produce the full brief; the AI is an optional second reader that can only propose items, each gated by Quote Lock and Number Guard ([ADR-0002](adr/0002-rules-first-ai-optional.md)) | ALCE: ~50% of LLM answers are not fully supported by their citations; K C et al.: LLM "missing information" precision ≈ 0.58; the demo must not depend on an API key or quota |
| 3 | Question ranking "blocks × openness × dependents" (illustrative) | Score = impact × expected information gain (log₂ of the option count) × (1 + 0.5·open dependents) − effort; the purpose question is pinned first when missing ([ADR-0004](adr/0004-template-questions-and-critic.md)) | Kobalczyk et al. (ICLR 2025): ask the question that splits the possibilities evenly; K C et al.: developers ask "why" first |
| 4 | Question Critic planned for Round 3 | Shipped in Round 2 as a rule-based lint on every template and edited question | Shen et al.: an LLM avoided all 14 interviewer mistakes in only 1/30 questions, so client questions are templates checked by rules |
| 5 | Encrypted answers stored on our server for 14 days | Answer and reply links carry the data in the URL fragment; nonce, 14-day expiry and revoke on the freelancer's side ([ADR-0003](adr/0003-answer-links-in-url-fragment.md)) | No personal data on any server; no database needed. Cost: the client presses "send" once to return the reply |
| 6 | Vagueness Lens word list | Restricted to the high-precision smell categories; numbers cancel time/size vagueness; "should" not flagged; "X or Y" flagged as an undecided choice; loopholes quote the whole clause | Femmer et al. precision table (0.70–0.96 vs 0.26–0.49); Paska's coordination-ambiguity rule |
| 7 | Gap Map per project type | Same idea, now four types with 12–15 decisions each, including **payment terms** (advance, milestones) and an **acceptance** ("when is it done") slot | Freelancer late-payment problems (Razorpay guide); developers say testing suffers most from unclear requests (K C et al.) |
| 8 | Scope Guard, Risk Radar, Build Handoff in Round 3 | Basic versions shipped in Round 2 (Scope Guard paste-and-check, Risk Radar phrases, Build Handoff export). Full versions stay in Round 3 | Cheap to build on the same engine; they make the central workflow stronger |
| 9 | Added (not in Round 1) | WhatsApp chat-export import, "What I understood" confirmation message, quote readiness, installable offline app | Fit the freelancer's existing workflow (Femmer et al.: tools are used only if they add no effort) |
| 10 | Tailwind, IndexedDB, Render, SQLite | Plain CSS design tokens, `localStorage` behind a `BriefStore` interface, Vercel static + one function, no database | Fewer dependencies (two at runtime) and less to secure; the storage interface lets Round 3 add sync without touching pages |
| 11 | Gmail + passkey sending, voice notes, screenshots in Round 2 plan's "reach" row | Moved to Round 3 | Each needs OAuth review, device APIs or a server; Round 2 shares by WhatsApp, link and copy instead, with a person always pressing send |

Nothing from the Round 1 "never" list changed: the app never states a fact without a quote, never
reads an inbox, never re-asks an answered question, never promises a price or date, and never sends
anything without the freelancer's action.

## After the Round 2 submission: Clarify Agent v2

| # | Round 2 agent | Agent v2 | Why |
| --- | --- | --- | --- |
| 12 | Every answer became a confirmed decision | Answers are classified first: clear, delegated ("Not sure"), vague or conflicting with the message; only clear answers become decisions ([ADR-0006](adr/0006-clarify-agent-v2.md)) | Li et al. (users contradict themselves), UoT (partial answers); AgentBench: v1 recorded 12 "not sure" answers as settled on dev personas |
| 13 | Rounds filled up to 5 questions | Only questions worth asking (importance ≥ 3); stop at quote-ready; standard terms proposed and confirmed in one tap | Kuhn et al. (needless questions), Zhang et al. ("Overton" defaults), STaR-GATE |
| 14 | Unanswered questions returned with the same words | No client sees the same question text twice; a decision is asked at most twice | Handa et al. (OPEN) user complaints |
| 15 | No measurement of the agent | AgentBench: simulated clients with hidden answers, dev + held-out, four policies (`npm run agentbench`) | CLAM, STaR-GATE, Zhang et al. evaluate with simulated users |
| 16 | Questions ranked by abstract impact; no price | Live Rupee Quote: a price range from the freelancer's own rates, rupee value per question added to the agent's score, the range narrowing per round, budget fit, a quote message ([ADR-0007](adr/0007-live-rupee-quote.md)) | Freelancers lose money between a vague request and a fixed price; EVPI measured in rupees |
| 17 | Skipped questions re-asked at full priority | Re-asks of skipped decisions rank after new questions | Answerability: a skipped question is less likely to be answered |
| 18 | "Mark as agreed" was the freelancer's own click | The client signs the exact agreement text in one tap; the SHA-256 fingerprint must match on the way back; changes since signed are listed ([ADR-0008](adr/0008-signoff-and-change-orders.md)) | Round 3 improvement 1, built early: disputes start with "I never agreed to that" |
| 19 | Scope Guard drafted a reply only | Change orders priced from the rate card, approved by the client the same way, added to the brief and the quote; "2 more pages" is now new work (was wrongly "already included") | Price the "small change" before doing it |
| 20 | The product stopped at the agreed brief | Delivery acceptance, invoice from approved records, UPI payment link and QR, MSMED Act terms and late-interest estimate, reminders, evidence pack ([ADR-0009](adr/0009-invoice-upi-msmed.md)) | Freelancers lose money after delivery; Indian clients pay by UPI |
| 21 | Change orders priced in rupees only | Each change order also states the extra working days (work ÷ the freelancer's day rate, editable), approved with the price ([ADR-0010](adr/0010-change-days-and-version-history.md)) | Round 3 improvement 1: a change costs time as well as money |
| 22 | One current version of the brief | Version history of the agreement text with a line diff; the version sent and the version signed are marked by fingerprint ([docs/HISTORY.md](HISTORY.md)) | Round 3 improvement 1: "what changed after they agreed?" |
| 23 | Each waiting step lived in its own tab; no reminders except for invoices | A waiting-on board across briefs (answers, signature, change order, delivery, payment) and one gentle reminder per item after a few quiet days, with the same link, sent by the freelancer ([ADR-0011](adr/0011-waiting-board-and-followups.md), [docs/FOLLOWUPS.md](FOLLOWUPS.md)) | Round 3 improvement 2, parts (c) and the local half of (d); Gmail and the relay need accounts and are not built |
| 24 | Every brief started from zero, even for a returning client | Client memory: terms the client confirmed before (payment terms, rounds of changes, content…) with receipts, how they paid, offered as proposals and asked as "same as last time?" in one tap ([ADR-0012](adr/0012-client-memory.md), [docs/CLIENTS.md](CLIENTS.md)) | Fewer questions for repeat clients without breaking the receipt rule |

## Round 3

| # | Before | Now | Why |
| --- | --- | --- | --- |
| 25 | Client pages, messages and documents in English only | Hindi, Tamil, Kannada, Telugu, Marathi and Bengali: questions and options shown in the client's language with the English option sent back; agreements, change orders, delivery notes and invoices bilingual under one fingerprint; messages and reminders translated; draft translations pending native review ([ADR-0013](adr/0013-client-pages-in-indian-languages.md), [docs/LANGUAGES.md](LANGUAGES.md)) | Round 3 improvement 3: clients read and approve what they understand |
| 26 | Requirements had to be typed or pasted | Voice notes (transcribed with word timings by a speech API, only when added) and screenshots (read in the browser, personal details covered) as input; receipts play the moment or show the place on the image; Quote Lock unchanged; MediaBench, 12 synthetic cases ([ADR-0014](adr/0014-voice-notes-and-screenshots.md), [docs/MEDIA.md](MEDIA.md)) | Round 3 improvement 2: clients send voice notes and screenshots |
| 27 | The freelancer sent every link by hand and the client had to send a reply link back; one device only | Answer relay (client replies arrive sealed and wait for review), sync across devices (sealed, merged brief by brief), and Send by email: a passkey approves each exact email, which opens in the freelancer's mail app (direct Gmail sending is written but not switched on, a change from the plan) ([ADR-0015](adr/0015-relay-sync-and-gmail.md), [docs/SENDING.md](SENDING.md)) | Round 3 improvement 1, parts (a), (b) and (d) |
