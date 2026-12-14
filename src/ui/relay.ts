// Answer relay in the browser (docs/SENDING.md). The freelancer's links carry a mailbox and key for the
// brief; the client's page seals its reply and posts it; the freelancer's app collects and opens them.
// A collected reply is the same payload as a reply link and goes through the same review page.
import { decodePayload, validatePaidReport, validateReplyPayload, validateSignReply, type RelayRef } from '../engine';
import { openMessage, randomSecret, relayFor, sealMessage } from '../engine/relay';

const SECRET_KEY = 'briefready.v1.relay';

/** The secret all of this freelancer's mailboxes are derived from (shared with synced devices). */
export function relaySecret(create = true): string | null {
  try {
    let s = localStorage.getItem(SECRET_KEY);
    if (!s && create) {
      s = randomSecret();
      localStorage.setItem(SECRET_KEY, s);
    }
    return s;
  } catch {
    return null;
  }
}

export function setRelaySecret(s: string) {
  try {
    localStorage.setItem(SECRET_KEY, s);
  } catch {
    /* ignore */
  }
}

let enabled: Promise<boolean> | null = null;
/** Whether this site has the relay switched on (storage configured on the server). */
export function relayEnabled(): Promise<boolean> {
  enabled ??= fetch('/api/relay')
    .then((r) => (r.ok ? r.json() : { enabled: false }))
    .then((b) => Boolean(b.enabled))
    .catch(() => false);
  return enabled;
}

/** Add this brief's mailbox to a link payload, when the relay is on. */
export async function withRelay<T extends object>(payload: T, briefId: string): Promise<T & { x?: RelayRef }> {
  if (!(await relayEnabled())) return payload;
  const secret = relaySecret();
  return secret ? { ...payload, x: await relayFor(secret, briefId) } : payload;
}

/** Client side: send the reply to the freelancer through the relay. Returns false if it could not. */
export async function postReply(ref: RelayRef, kind: 'r' | 'k' | 'p', payload: string): Promise<boolean> {
  try {
    const sealed = await sealMessage(ref, { kind, payload });
    const r = await fetch(`/api/relay?box=${ref.m}`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: sealed });
    return r.ok;
  } catch {
    return false;
  }
}

export interface Arrived {
  briefId: string;
  kind: 'r' | 'k' | 'p';
  payload: string;
  at: number;
}

/** Freelancer side: collect the replies waiting in these briefs' mailboxes. */
export async function collect(briefIds: string[]): Promise<Arrived[]> {
  const secret = relaySecret(false);
  if (!secret || !briefIds.length || !(await relayEnabled())) return [];
  const out: Arrived[] = [];
  const seen = new Set<string>();
  await Promise.all(
    briefIds.slice(0, 50).map(async (briefId) => {
      const ref = await relayFor(secret, briefId);
      const res = await fetch(`/api/relay?box=${ref.m}`).catch(() => null);
      if (!res?.ok) return;
      const { messages } = (await res.json().catch(() => ({ messages: [] }))) as { messages?: unknown };
      for (const sealed of Array.isArray(messages) ? messages : []) {
        if (typeof sealed !== 'string') continue;
        try {
          const msg = await openMessage(ref, sealed);
          if (seen.has(msg.payload)) continue;
          // Validate exactly as the reply pages do; anything that does not belong to this brief is dropped.
          const raw = await decodePayload(msg.payload);
          const reply = msg.kind === 'r' ? validateReplyPayload(raw) : msg.kind === 'p' ? validatePaidReport(raw) : validateSignReply(raw);
          if (reply.b !== briefId) continue;
          seen.add(msg.payload);
          out.push({ briefId, kind: msg.kind, payload: msg.payload, at: reply.at });
        } catch {
          /* not sealed for this mailbox, or damaged: ignore */
        }
      }
    }),
  );
  return out.sort((a, b) => b.at - a.at);
}
