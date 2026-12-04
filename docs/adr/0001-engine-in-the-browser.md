# ADR-0001: The analysis engine runs in the browser, in TypeScript

- Status: accepted (2026-12-05)
- Supersedes: Round 1 plan item "Backend: Python FastAPI runs the rule engine"

## Context

The Round 1 plan put the rule engine in a Python FastAPI backend with a React frontend. Round 2 is
judged by people opening a public link with no help. The plan also promises "works when the AI is
down" and "your history stays with you".

## Decision

Implement the engine as pure TypeScript in `src/engine`, executed in the browser. The only server
code is an optional AI proxy function.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Python FastAPI engine (Round 1 plan) | Adds a server that must stay up for judges (cold starts on free hosting, CORS, an extra failure point); every message would leave the device |
| Python engine compiled to WebAssembly (Pyodide) | ~10 MB download and multi-second start; poor first impression |
| Same logic in both Python and TypeScript | Two implementations drift; doubles the test burden |

## Consequences

- The message never leaves the browser unless the user asks for the AI read (privacy by default).
- The product works offline after load and costs nothing to host.
- The engine has no DOM dependency, so the same code runs in Node for tests, BriefBench and a future
  server or CLI.
- Python skills move to the evaluation tooling and the Round 3 Gmail/voice services.
