# CodeAstra India 2026 — Round 2 submission (Team Picka)

Team leader: Nikhil V · Member: Vaishnavi D N S · Product: **BriefReady**

## Links

| Item | Link |
| --- | --- |
| Working project | https://briefready-bice.vercel.app |
| Source code | https://github.com/Nikhi00718/briefready |
| Updated project PDF | `BriefReady_TeamPicka_Round2.pdf` (in the repo under `docs/`) |

Both links open without sign-in (checked from a cookie-less client). Briefs are stored in the
visitor's own browser, so each judge starts with an empty board and the one-click examples.

**Two-minute path for judges:** open the link → click *Bakery website* → *Review message* →
look at Confirmed / Unclear / Missing and the highlighted message → *Share 5 questions* →
*Preview client page* → tap answers → *Done — send my answers* → open the reply link →
*Apply to the brief* (readiness 3/14 → 8/15) → *Copy brief* or *Document (edit)*.

## 1. List of completed features

Central workflow (the scored part):
1. Paste a vague request (or a WhatsApp chat export) → draft brief in under a second, in the browser.
2. **Confirmed requirements**, each with the client's exact words as a receipt (**Quote Lock**).
3. **Unclear wording** with what each phrase could mean (**Vagueness Lens**, English + Hinglish).
4. **Missing decisions** from a per-project-type checklist (**Gap Map**: website, app, design, custom; 12–15 decisions each, including payment terms and "when it counts as done").
5. **Original request quoted** in the brief, with highlights linking each phrase to its item.
6. **Deliverables checklist**, one action per line, each traced to a quote or an answer.
7. **Questions for the client**: one plain question per open decision, quoting the client's words, with tap options and "Other", ranked by impact × expected information gain; top 5 per round.
8. **Edit everything**: items (edit, add as assumption, mark clear, remove), questions (edit, deselect, add, don't ask), deliverables, scope fence, title, notes, and the whole document as free text.
9. **Copy and export**: Markdown, plain text, WhatsApp text, `.md` download, print to PDF, open in WhatsApp; personal details masked by default.

Agent and trust features:
10. **Clarify Agent** rounds: approve → share a one-tap answer link (no login) → client answers → reply link applied → follow-up decisions added or pruned → next round. Max 5 questions × 3 rounds, Stop/Resume, never re-asks (**Decision Log**).
11. **Number Guard**: numbers in an item must match its quote; approximate amounts stay unclear.
12. **Question Critic**: flags jargon, double questions, length, leading wording, asking the client for solutions.
13. **Risk Radar**: "unlimited revisions", "until satisfied", "free support forever", "pay after launch".
14. **Privacy Shield**: phones, emails, UPI IDs, links, ID numbers masked in exports and before AI.
15. **Prompt-injection guard**: instruction-like text is treated as data, struck through, reported.
16. **Kick-off readiness** meter and **quote readiness** (open decisions that still change the price).
17. **Answer-link security**: random nonce per round, 14-day expiry, revoke, one reply per round, strict validation.
18. **Agent Trace**: every step in plain words.
19. **Scope Guard (basic)**: paste a later "small change" message → new work vs already agreed → drafted reply.
20. **"What I understood" message** and **Build Handoff** export for builders or AI coding tools.
21. **Waiting-on board** of saved briefs; wipe all in one click.
22. **Optional AI second read** (Gemini / Anthropic / OpenAI-compatible via server env); every proposal passes Quote Lock; blocked ones are shown with the reason. Off on the public demo (no key), and the UI says so.
23. Installable web app that works offline after the first visit; responsive down to phone width.

Quality evidence: 112 automated tests (unit, behaviour, security, BriefBench); BriefBench results
quote precision 100%, number fidelity 100%, gap recall 93.7% (88.2% held-out), false flags 3.2%.

## 2. Technology and implementation details

- **Language and frameworks**: TypeScript (strict), React 19, Vite 8; Vitest for tests; GitHub Actions CI (typecheck, tests, build, `npm audit`).
- **Architecture**: a pure TypeScript domain engine (`src/engine`, no DOM or network) is the product; the React UI calls only its public API; storage sits behind a `BriefStore` interface; the AI is a provider-agnostic server handler. Dependencies point inward. Details: `docs/ARCHITECTURE.md`, ADRs 0001–0005.
- **Engine pipeline**: clean input → Privacy Shield → project-type detection → Vagueness Lens + Risk Radar → rule extraction with exact character spans (goal, pages, features glossary, payments, platforms, design items, content, design references, deadlines, budgets, cue-based slots, "X or Y" choices, loophole clauses, need-clauses) → Gap Map slot states → question drafting and ranking → deliverables and scope fence → trace.
- **Question ranking**: score = impact (price 3, timeline 3, scope 2, legal 2, design/content/tech 1) × log₂(number of options) × (1 + 0.5 × open dependent decisions) − effort; computed exactly with no model calls (Kobalczyk et al., ICLR 2025).
- **Answer links**: JSON → deflate-raw → base64url in the URL fragment (`#/a/…`, `#/r/…`); 16 KB / 64 KB caps; field-level validation; nonce, expiry and round checks before applying.
- **Hosting and security**: Vercel static hosting + one Node function; CSP `script-src 'self'`, no inline scripts, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, HSTS; no `innerHTML` anywhere (tested); AI endpoint POST/JSON only, size cap, per-IP rate limit, timeout, generic errors, key never leaves the server (tested). Threat model: `docs/SECURITY.md`.
- **Research basis**: six papers read in full with design decisions recorded (`docs/research/`).

## 3. Changes made to the original plan

Summary (full table with reasons in `docs/CHANGES.md`):
1. Engine moved from a Python server to TypeScript in the browser — no server to fail during judging, private by default.
2. Rules first, AI optional and gated — literature shows LLM citations and "missing info" are unreliable.
3. Question ranking made exact (expected information gain) and the purpose question asked first.
4. Question Critic moved from Round 3 into Round 2.
5. Answer links carry data in the URL fragment instead of a server database.
6. Vagueness Lens limited to high-precision categories; "X or Y" choices and loophole clauses added.
7. Gap Map extended with payment terms and acceptance decisions.
8. Basic Scope Guard, Risk Radar and Build Handoff pulled forward; WhatsApp chat import, "what I understood" message, quote readiness and offline install added.
9. Gmail + passkey, voice notes and screenshots moved to Round 3.

## 4. Three major improvements for Round 3

(Details, build plan and success measures in `docs/ROUND3.md`.)
1. **Kick-off Pack with client sign-off + Scope Guard v2 change orders** — versioned agreed brief, one-tap client sign-off with a content hash, change requests checked against the signed version and priced from the freelancer's rate card.
2. **Hands-free sending** — send-only Gmail with a passkey signature on every email, an end-to-end encrypted answer relay so answers arrive automatically, one approved reminder per round, and a synced waiting-on board.
3. **Voice notes and chat screenshots as input** — Hinglish transcription with timestamped receipts ("0:42 in the voice note") and OCR with face/phone redaction, keeping Quote Lock's "no receipt, no fact" rule for audio and images.
