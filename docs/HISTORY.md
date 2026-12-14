# Version history

**What it does.** Every saved change to a brief leaves a version: the agreement text as it stood
(the same deterministic text that sign-off fingerprints, docs/SIGNOFF.md), when it changed, and why.
The **History** tab lists the versions, marks the one sent for sign-off and the one the client
signed, and shows a line diff between any two. "Compare with the signed version" answers the question
disputes start with: what changed after the client agreed?

Demo (clear dental-clinic sample): version 1 is the first review → send for sign-off at ₹25,500
(version 2, marked "Sent for sign-off", later "Signed by …") → rename the project (version 3, "Changed:
AGREEMENT: Smile Care website") → the diff shows one line out, one line in, with the unchanged lines
folded.

## How versions are kept

| Rule | Why |
| --- | --- |
| A version is the agreement text, not the whole brief | It is what the client reads and signs; private notes, the trace and the quote's working stay out |
| A save that leaves the text unchanged adds nothing | Typing in notes or reviewing questions is not a new version |
| Edits within 5 minutes merge into one version, unless the brief's version counter moved or that version was sent to the client | One version per working session, not one per keystroke |
| An edit undone within the window removes the merged version | No empty "changed and changed back" versions |
| A version sent for sign-off is never merged or dropped | Its text must stay exactly as sent; its SHA-256 matches the agreement's fingerprint, which is how the tab marks it sent or signed |
| At most 20 versions per brief; the first one and every sent one are kept | Browser storage is small (about 5 MB for the whole app) |
| What changed: the first line added or removed ("Changed: …", "Added: …", "Removed: …") | A label you can read in the list without opening the diff; read from the text, because the latest step in the brief's log is often an action that did not change the text |

The diff is a longest-common-subsequence line diff (`diffLines`, at most 600 lines per side), shown
with two lines of context and the rest folded ("… 33 unchanged lines").

## Storage

Versions live in `localStorage` under `briefready.v1.history.<brief id>`, next to the brief, through
the same `BriefStore` interface (`history(id)`); deleting a brief or "wipe all" deletes its history,
and a brief dropped by the 50-brief limit loses its history too. Damaged history data is ignored. If
storage is full, the store keeps the first and the latest five versions; the brief itself is saved
either way.

## Limits

- History starts with this release: briefs saved before it begin at "First version" on their next save.
- Versions are kept in this browser only, like the briefs.
- The history is the freelancer's own record; the client's evidence is the signed text in their sent
  message, which the fingerprint ties to one version here.

## Code map

`src/engine/history.ts` (`snapshotText`, `recordVersion`, `diffLines`, `versionStatus`),
`src/storage/store.ts` (`LocalBriefStore.history`, recorded on `save`),
`src/ui/components/HistoryPanel.tsx`; tests in `tests/history.test.ts`.
