# Contributing

## Setup

```powershell
npm ci; npm run dev
```

Before a pull request: `npm run typecheck`, `npm test`, `npm run build` must pass. CI runs the same.

## Rules of the codebase

- `src/engine` stays pure: no React, no DOM, no `fetch`, no storage. The UI calls only `src/engine/index.ts`.
- A fact needs a receipt. Never create a confirmed item without a quote span, a client answer or the freelancer's action.
- Never render user or link content as HTML. No `innerHTML`, `dangerouslySetInnerHTML` or `eval` (a test enforces it).
- Untrusted input (messages, link payloads, AI output) is validated and size-capped at the boundary.
- Every bug fix comes with a regression test.

## Add a project type

1. Create `src/engine/projects/<type>.ts` exporting a `ProjectTemplate` (copy `custom.ts`).
2. Use shared slots from `projects/common.ts` where they fit.
3. Register it in `projects/index.ts` and add the type to `ProjectType` in `types.ts`.
4. Add detection signals in `detect.ts`.
5. `npm test` — the Question Critic test checks every new question automatically. Add BriefBench cases.

## Add a vague phrase or language

Add an entry to `VAGUE` (or `RISKS`) in `src/engine/lexicon/vague.ts` with readings and the slot it
affects, plus a test in `tests/core.test.ts`. Prefer phrases that are vague in almost every context
(Femmer et al. measured how often dictionary checks are wrong).

## Add an AI provider

Add a branch in `callProvider` in `server/extract.ts`. The browser side and Quote Lock do not change.
