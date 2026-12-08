// Version history (docs/HISTORY.md). Every saved change to a brief leaves a snapshot of its agreement
// text, the same deterministic text sign-off fingerprints, so a version the client signed can be found in
// the history by its fingerprint and any two versions can be compared line by line. Pure functions:
// the store decides where snapshots live.
import { agreementText, signedAgreement } from './signoff';
import { sha256Hex } from './sha256';
import type { Brief } from './types';

export interface BriefVersion {
  /** 1, 2, 3… in this browser. */
  n: number;
  at: string;
  /** The brief's own version counter when the snapshot was taken. */
  v: number;
  /** What changed, from the brief's trace (or "Edited"). */
  cause: string;
  text: string;
  hash: string;
}

export type DiffLine = { op: 'same' | 'add' | 'del'; text: string };

/** Edits within this window that do not change the brief's version counter make one version, not many. */
export const COALESCE_MS = 5 * 60 * 1000;
export const MAX_VERSIONS = 20;
const MAX_LINES = 600;

/** The text a version records: the agreement text, with the price of the latest agreement sent or signed. */
export function snapshotText(brief: Brief): string {
  const live = [...(brief.agreements ?? [])].reverse().find((a) => a.kind === 'brief' && !a.revoked && !a.declined);
  return agreementText(brief, { price: (live ?? signedAgreement(brief))?.price });
}

/** Hashes of every text sent to the client (signed or not): those versions are never merged or dropped. */
function sentHashes(brief: Brief): Set<string> {
  return new Set((brief.agreements ?? []).filter((a) => a.kind === 'brief').map((a) => a.hash));
}

/** What changed: the latest trace step since the last version, or else the first changed line. */
function causeSince(brief: Brief, since: string | undefined, before: string, after: string): string {
  const steps = brief.trace.filter((t) => !since || t.at > since);
  const last = steps[steps.length - 1];
  if (last) return last.text.replace(/\s+/g, ' ').slice(0, 160);
  const d = diffLines(before, after);
  const add = d.find((x) => x.op === 'add' && x.text.trim());
  const del = d.find((x) => x.op === 'del' && x.text.trim());
  const line = (x: DiffLine) => x.text.replace(/^[-\d.\s]+/, '').replace(/\s+/g, ' ').slice(0, 100);
  return add ? `Edited: ${line(add)}` : del ? `Removed: ${line(del)}` : 'Edited';
}

/**
 * Add the brief as it is now to its history. Returns the same array when nothing in the agreement text
 * changed. Quick successive edits merge into the last version unless that version was sent to the client.
 */
export function recordVersion(history: readonly BriefVersion[], brief: Brief, now = new Date()): BriefVersion[] {
  const text = snapshotText(brief);
  const hash = sha256Hex(text);
  const last = history[history.length - 1];
  if (last && last.hash === hash) return history as BriefVersion[];
  const at = now.toISOString();
  const sent = sentHashes(brief);
  if (last && last.v === brief.version && !sent.has(last.hash) && now.getTime() - Date.parse(last.at) < COALESCE_MS && history.length > 1) {
    const prev = history[history.length - 2];
    // Merged back to the version before: the edit was undone.
    if (prev.hash === hash) return history.slice(0, -1);
    return [...history.slice(0, -1), { ...last, at, text, hash, cause: causeSince(brief, prev.at, prev.text, text) }];
  }
  const next = [...history, { n: (last?.n ?? 0) + 1, at, v: brief.version, cause: last ? causeSince(brief, last.at, last.text, text) : 'First version', text, hash }];
  while (next.length > MAX_VERSIONS) {
    // Drop the oldest version that was never sent; keep the first one as the starting point.
    const i = next.findIndex((h, k) => k > 0 && !sent.has(h.hash));
    next.splice(i > 0 && i < next.length - 1 ? i : 1, 1);
  }
  return next;
}

/** Line diff (longest common subsequence). Blank lines are kept so sections stay readable. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split('\n').slice(0, MAX_LINES);
  const b = after.split('\n').slice(0, MAX_LINES);
  const n = a.length;
  const m = b.length;
  const lcs: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ op: 'same', text: a[i] });
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) out.push({ op: 'del', text: a[i++] });
    else out.push({ op: 'add', text: b[j++] });
  }
  while (i < n) out.push({ op: 'del', text: a[i++] });
  while (j < m) out.push({ op: 'add', text: b[j++] });
  return out;
}

/** How a version relates to sign-off: the text the client signed, or one sent and not signed. */
export function versionStatus(brief: Brief, v: BriefVersion): { signedBy?: string; signedAt?: string; sent?: boolean; agreementN?: number } {
  const a = [...(brief.agreements ?? [])].reverse().find((x) => x.kind === 'brief' && x.hash === v.hash);
  if (!a) return {};
  return a.signed ? { signedBy: a.signed.name, signedAt: a.signed.at, agreementN: a.n } : { sent: true, agreementN: a.n };
}
