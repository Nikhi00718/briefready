# ADR-0005: Static hosting on Vercel with one optional serverless function

- Status: accepted (2026-12-05)
- Supersedes: Round 1 plan items "Render backend, SQLite"

## Decision

Build with Vite to static files, host on Vercel, serve strict security headers from `vercel.json`,
and run `api/extract.ts` as the only function. No database in Round 2.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Render free web service + SQLite | Cold starts of ~30–60 s would greet judges; persistent disk not free |
| GitHub Pages | No serverless function and no custom headers (CSP via meta only) |

## Consequences

Public link with no sign-in; zero running cost; headers enforce CSP; the AI function is disabled
until a key is added in the Vercel project settings.
