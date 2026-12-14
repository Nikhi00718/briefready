# Traceability: requirement → code → test

| ID | Requirement (short) | Code | Tests |
| --- | --- | --- | --- |
| FR-1 | Paste and review | `ui/pages/NewBrief.tsx`, `engine/brief.ts#analyze` | `brief.test.ts` › review |
| FR-2 | Detect / change project type | `engine/detect.ts`, `brief.ts#changeProjectType` | `core.test.ts` › detection; `brief.test.ts` › changing the project type |
| FR-3 | Samples | `ui/samples.ts` | manual (browser run) |
| FR-4 | Quote Lock on rule items | `engine/extract.ts` (spans), `text.ts#findQuote` | `brief.test.ts` › Quote Lock invariant; BriefBench quote precision |
| FR-5 | Vagueness Lens | `engine/lexicon/vague.ts`, `vagueness.ts` | `core.test.ts` › Vagueness Lens |
| FR-6 | Gap Map / missing | `engine/projects/*`, `gapMap.ts` | `brief.test.ts` › bakery; BriefBench gap recall |
| FR-7 | Number Guard | `engine/numbers.ts#numberGuard` | `core.test.ts` › Number Guard; BriefBench number fidelity |
| FR-8 | Privacy Shield | `engine/privacy.ts` | `core.test.ts` › Privacy Shield; `security.test.ts` › privacy |
| FR-9 | Injection as data | `engine/extract.ts#findInjection`, `lexicon/vague.ts#INJECTION` | `brief.test.ts` › prompt injection |
| FR-10 | Readiness | `engine/gapMap.ts#computeReadiness` | `brief.test.ts` › clear request |
| FR-11 | Agent Trace | `engine/brief.ts#trace` | `brief.test.ts` (trace assertions) |
| FR-12 | Template questions quoting the client | `engine/questions.ts#draftQuestion` | `brief.test.ts` › unclear questions quote the client |
| FR-13 | Ranking | `engine/questions.ts#scoreParts`, `rankQuestions` | `brief.test.ts` › ranking |
| FR-14 | Approve/edit before sharing | `engine/agent.ts`, `ui/components/AgentPanel.tsx` | `brief.test.ts` › agent loop |
| FR-15 | Question Critic | `engine/critic.ts` | `brief.test.ts` › Question Critic |
| FR-16–18 | Share, answer, apply | `engine/agent.ts`, `links.ts`, `ui/pages/AnswerPage.tsx`, `ReplyPage.tsx` | `brief.test.ts` › share → reply → apply |
| FR-19 | Never re-ask | `engine/agent.ts#applyAnswers`, `brief.ts#refreshQuestions` | `brief.test.ts` › never re-asks |
| FR-20 | Stop rules | `engine/brief.ts#selectRound`, `agent.ts#stopAgent` | `brief.test.ts` › stops after three rounds |
| FR-21 | Expiry, revoke, nonce | `engine/agent.ts#checkReply` | `brief.test.ts` › rejects forged… replies |
| FR-22 | Edit items | `engine/edits.ts` | `brief.test.ts` › Number Guard on edits |
| FR-23 | Deliverables | `engine/deliverables.ts` | `brief.test.ts` › markdown sections |
| FR-24 | Scope Fence | `engine/deliverables.ts#buildScopeFence` | `brief.test.ts` › markdown sections |
| FR-25 | Copy / export | `engine/export.ts`, `ui/pages/BriefPage.tsx` | `brief.test.ts` › edits and exports |
| FR-26 | Saved briefs, wipe | `storage/store.ts` | `security.test.ts` › storage |
| FR-27 | Optional AI via Quote Lock | `server/extract.ts`, `engine/quoteLock.ts`, `edits.ts#mergeAiProposals` | `brief.test.ts` › Quote Lock for AI; `security.test.ts` › AI endpoint |
| FR-28 | Scope Guard | `engine/scope.ts` | `brief.test.ts` › Scope Guard |
| FR-29 | Risk Radar | `engine/lexicon/vague.ts#RISKS`, `vagueness.ts#scanRisks` | `core.test.ts` › Risk Radar |
| FR-30 | "What I understood" | `engine/export.ts#understoodMessage` | `brief.test.ts` › exports |
| FR-31 | Build Handoff | `engine/export.ts#buildHandoff` | `brief.test.ts` › exports |
| FR-32 | WhatsApp export import | `engine/whatsapp.ts` | `brief.test.ts` › WhatsApp chat export |
| FR-33 | Quote readiness | `engine/gapMap.ts#priceBlockers` | `brief.test.ts` › quote readiness |
| NFR-3 | Security | `vercel.json`, `server/extract.ts` | `security.test.ts` |
| NFR-6 | Engine has no DOM/network | `src/engine/**` | review; engine tests run in Node |
