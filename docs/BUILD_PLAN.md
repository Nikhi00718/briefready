# Build plan (working notes for Round 2)

Internal plan used while building. The spec is `SPEC.md`; this file records concrete design choices
so work can resume from any point.

## Module layout

```
src/engine/  types text privacy numbers lexicon/{vague,features} projects/{types,website,app,design,custom,index}
             detect vagueness extract quoteLock gapMap questions critic agent deliverables brief export links
             scope (Scope Guard) risk (Risk Radar inside lexicon) whatsapp (chat-export cleaner) index
src/ai/client.ts            calls /api/extract
src/storage/store.ts        BriefStore interface + localStorage implementation
src/ui/                     App, router, pages/{Home,Brief,Answer,Reply,How}, components/*
server/extract.ts           provider-agnostic handler (env BRIEFREADY_AI_PROVIDER/KEY/MODEL/BASE_URL)
api/extract.ts              Vercel function wrapper
tests/                      vitest unit tests + briefbench + e2e (playwright, msedge)
bench/briefbench.json       labelled requests (dev + held-out)
```

## Slots (Gap Map) — website

goal (+2 bonus, asked first when missing) · pages · features (multi) · payments (applies only if a
feature implies payment; answer Online/Both activates gateway) · gateway (hidden) · content (photos
mentioned without text activates copy) · copy (hidden) · design · deadline · budget · domain ·
revisions · maintenance ("myself" adds deliverable "simple way to edit prices and photos") ·
acceptance. Slot kinds: `deliverable` (goes to checklist) or `term` (agreed terms).

App: goal, platforms, users/login, features, payments, admin, design, deadline, budget, publishing
(pruned when answer is "web only"), revisions, maintenance, acceptance.
Design: goal, items, quantity, usage (print/social/web), brand, style, content, deadline, budget,
revisions, files & rights, acceptance.
Custom: goal, deliverables, features, audience, content, style, deadline, budget, revisions, updates
(communication), acceptance, maintenance.

## Question score

score = impact × log2(k) × (1 + 0.5·open dependents) − effort; goal pinned first when missing
impact weights: price 3, timeline 3, scope 2, legal 2, design 1, content 1, tech 1 (cap 8);
k = number of options without "Other" (readings for unclear items); effort 0.5 if multi-select.
Ties: unclear before missing, then template order. Top 5 pre-selected per round; max 3 rounds.

## Extractors

goal ("website for my bakery", "I run a salon") · count(unit) · features (lexicon) · payments ·
content (provider verbs) · design (references "like X", colours, existing logo) · deadline (dates,
durations with time cue) · budget (money; approximator → unclear with readings; upper → confirmed
"up to") · platforms · designItems · cues (generic: first cue → clause) · fallback need-clauses
("should/need/want/chahiye …" not covered) → features item.
Coordination "X or Y" between choice terms → unclear "choice not made".
Injection phrases → warning, clause excluded.

## Links

`#/a/<z.|j.payload>` question link; `#/r/<payload>` reply. deflate-raw + base64url. Caps: 16 KB
encoded, 64 KB inflated. Fields: v,b,r,n(nonce),e(expiry),t,g,q[{i,t,o,m}] / v,b,r,n,a[{i,v}],at.

## Extra features added after the "make it stronger" request

1. **Scope Guard (basic)** — paste a later message; new features not in the agreed brief are
   flagged "outside scope" with a drafted polite reply (FR-28).
2. **Risk Radar** — contract-risk phrases (unlimited revisions, until satisfied, lifetime support,
   pay after launch) flagged with a suggested safer term (FR-29).
3. **"What I understood" message** — a client-facing summary to confirm the brief (FR-30).
4. **Build Handoff export** — checklist + acceptance criteria + receipts as Markdown for builders or
   AI coding tools (FR-31).
5. **WhatsApp chat-export cleaner** — paste an exported chat; timestamps and sender prefixes removed,
   only the client's lines kept (FR-32).
6. **Waiting-on board** — home page lists briefs by state (needs your OK, waiting for client, ready).
7. **Quote readiness** — shows which price-blocking decisions are still open (FR-33).
8. **Installable, offline** — web app manifest + service worker (NFR-1).
