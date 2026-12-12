# Architecture

## 1. Shape of the system

```mermaid
flowchart LR
  subgraph Browser["Browser (all core work happens here)"]
    UI["UI layer<br/>React pages + components"] --> API["Engine public API<br/>src/engine/index.ts"]
    API --> ENG["Engine modules<br/>pure TypeScript, no DOM"]
    UI --> STORE["Storage adapter<br/>localStorage"]
    UI --> LINKS["Answer links<br/>URL fragment codec"]
    UI -. optional .-> AIC["AI client<br/>src/ai/client.ts"]
  end
  AIC -. masked text only .-> FN["/api/extract<br/>serverless function"]
  FN -. JSON proposals .-> AIC
  FN -. if a key is set .-> LLM["LLM provider<br/>Groq on the live site"]
  UI -. voice note, when added .-> STT["/api/transcribe"] -.-> WH["Whisper (Groq)"]
  UI == sealed replies ==> RL["/api/relay"] ==> KV[("Upstash Redis<br/>ciphertext only")]
  UI == sealed snapshot ==> SY["/api/sync"] ==> KV
```

- **The engine is the product.** It runs in the browser, needs no network, and is the only place
  that decides what is a fact (NFR-1, NFR-6).
- **The server is optional for the core.** Reading a message, the brief, questions, quote, sign-off, change orders
  and invoices need only static files. The server adds the AI second read, voice notes, replies that arrive by
  themselves, and sync. It stores only ciphertext ([SENDING.md](SENDING.md)).
- **The AI never decides.** Its proposals enter through `mergeAiProposals`, which applies Quote Lock
  and Number Guard; it cannot create "missing" items, questions, or send anything.

## 2. Layers and dependency rule

```
ui  ──►  engine (public API only)   ──►  engine internals
ui  ──►  storage, ai client
engine ──► nothing outside src/engine
```

Dependencies point inward only. The engine imports no React, no browser API, no network; it can be
run in Node tests, a CLI, or a future server unchanged.

## 3. Engine modules

| Module | Responsibility | Paper basis |
| --- | --- | --- |
| `text.ts` | input cleaning, folding, span-preserving search, sentences and clauses | K C et al. (spans not strings) |
| `privacy.ts` | Privacy Shield: find and mask emails, phones, URLs, UPI IDs, ID numbers | — |
| `numbers.ts` | parse money, durations, counts, dates; approximators; Number Guard | ALCE (support check) |
| `lexicon/vague.ts` | Vagueness Lens dictionary (English + Hinglish) by category with readings | Femmer et al. |
| `lexicon/features.ts` | feature glossary (online ordering, booking, login …) | Paska (glossary search) |
| `projects/*.ts` | Gap Map templates per project type: slots, impacts, detectors, question templates, follow-ups | Femmer RQ3, Kobalczyk |
| `lexicon/indic.ts` | nine Indian languages mixed with English: want, don't want, amounts, weeks; language detection ([LANGUAGES.md](LANGUAGES.md)) | — |
| `negation.ts` | features the client names only to rule them out | — |
| `sources.ts` | voice notes and screenshots as text with a time or a place for each word ([MEDIA.md](MEDIA.md)) | — |
| `relay.ts`, `sync.ts` | sealing of replies, snapshots and their merge | — |
| `mail.ts` | email text, passkey check, mail-app draft | — |
| `pricing/`, `signoff.ts`, `invoice.ts`, `i18n/` | quote, agreements and change orders, invoices, client-page languages | — |
| `detect.ts` | project type detection | — |
| `vagueness.ts` | scan the message with the lens; suppression rules (numbers cancel vagueness; "should" ignored) | Femmer et al. |
| `extract.ts` | rule extraction of confirmed/unclear items with spans; coordination ("X or Y") | Paska |
| `quoteLock.ts` | verify AI proposals: quote exists, slot cue present, numbers match | ALCE |
| `gapMap.ts` | slot status, readiness | — |
| `questions.ts` | draft questions from templates, score = impact × EIG × (1 + dependents) − effort | Kobalczyk et al., Shen et al. |
| `critic.ts` | Question Critic rules | Shen et al. |
| `agent.ts` | Clarify Agent: rounds, approve, share, apply answers, prune, stop rules, trace | Kobalczyk et al. |
| `deliverables.ts` | deliverables checklist and Scope Fence | — |
| `brief.ts` | `analyze()` orchestration and `recompute()` | — |
| `export.ts` | Markdown, plain text, WhatsApp text | — |
| `links.ts` | answer/reply link encode, decode, validate, expiry, nonce | — |

## 4. Main flow (FR-1 → FR-11)

```mermaid
sequenceDiagram
  participant U as Freelancer
  participant UI
  participant E as Engine
  U->>UI: paste message, Review
  UI->>E: analyze(text, type?)
  E->>E: clean → mask (Privacy Shield) → detect type
  E->>E: lens scan → rule extraction (spans) → Number Guard
  E->>E: Gap Map slot states → questions (score, top 5) → deliverables, scope fence
  E-->>UI: Brief (+ Agent Trace)
  UI-->>U: confirmed / unclear / missing, questions, checklist
```

## 5. Clarify Agent state machine (FR-12 → FR-21)

```mermaid
stateDiagram-v2
  [*] --> AwaitingApproval: analyze()
  AwaitingApproval --> AwaitingClient: shareRound() (user action)
  AwaitingClient --> AwaitingApproval: applyAnswers() and open slots remain
  AwaitingClient --> Ready: applyAnswers() and all slots settled
  AwaitingApproval --> Ready: all slots settled
  AwaitingClient --> RoundLimit: round 3 answered, slots still open
  AwaitingApproval --> Stopped: stop() (user)
  AwaitingClient --> Stopped: stop() (user)
  Ready --> [*]
```

The planner is plain code. It is deterministic: the same brief and answers give the same next round.

## 6. Answer links (FR-16 → FR-21)

```
question link:  https://<host>/#/a/<payload>      payload = base64url(deflate(JSON))
reply link:     https://<host>/#/r/<payload>
```

- Everything after `#` stays in the browser; it is never sent to the server or logged by hosting.
- The question payload carries brief id, round, a random nonce, expiry, greeting and ≤ 5 questions.
- The reply payload carries brief id, round, the same nonce and the answers.
- The freelancer's browser accepts a reply only if the brief exists locally, the round matches, the
  nonce matches the live round, and the link has not expired or been revoked.
- Payloads are validated field by field with size caps before use and rendered as text only.

## 7. Data model

Defined in `src/engine/types.ts`. A `Brief` holds the original and masked message, items (with
quotes and spans), slot states, questions, decisions, deliverables, scope fence, trace and agent
status. It is a plain JSON object, so storage and export are trivial and versioned (`version`).

## 8. Extension points

- **New project type**: add `src/engine/projects/<type>.ts` exporting a `ProjectTemplate`, register
  it in `projects/index.ts`. No engine change.
- **New vague phrase or language**: add entries in `lexicon/vague.ts` (with a test case).
- **New AI provider**: add a provider in `server/providers.ts`; the client and Quote Lock are unchanged.
- **New storage**: implement the `BriefStore` interface (briefs) or `Kv` in `server/relay.ts` (sealed data).
- **New client language**: a catalog in `i18n/`; **new language to read**: an entry in `lexicon/indic.ts`.
- **New sharing channel**: a UI action that uses `export.ts` and `links.ts`.

## 9. Deployment

Vite builds static files to `dist/`. Vercel serves them with security headers from `vercel.json`
and runs `api/*.ts` as Node functions: `extract`, `transcribe`, `relay`, `sync` and `gmail` (off). Each one
reports itself off without its key, and the UI then hides or explains that part.
