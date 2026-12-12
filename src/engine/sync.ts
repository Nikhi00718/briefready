// Device sync (docs/SENDING.md, ADR-0015): one vault per freelancer, its id and key derived from a sync
// secret shared between their devices by a link. The vault holds one sealed snapshot of the briefs and
// settings; devices merge brief by brief. Sealing as in relay.ts (AES-256-GCM, done in the browser).
import { deflate, LinkError, toB64url } from './links';
import { digest, openBytes, sealBytes } from './relay';
import type { Brief } from './types';

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });
export const MAX_SEALED_SNAPSHOT = 900 * 1024;

// ── sync ───────────────────────────────────────────────────────────────────

export interface Vault {
  id: string;
  key: Uint8Array;
}

export async function vaultFor(secret: string): Promise<Vault> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(secret)) throw new LinkError('This sync link is damaged.');
  return {
    id: toB64url(await digest(`briefready-sync-id\0${secret}`)).slice(0, 32),
    key: await digest(`briefready-sync-key\0${secret}`),
  };
}

/** Settings that follow the freelancer between devices (passkeys do not: they belong to a device). */
export interface SyncSettings {
  at: string;
  name?: string;
  rates?: unknown;
  payee?: unknown;
  /** The relay secret, so every device can collect the clients' replies. */
  relay?: string;
}

export interface Snapshot {
  v: 1;
  briefs: Brief[];
  /** Brief id → when it was deleted, so a deletion is not undone by another device's copy. */
  deleted: Record<string, string>;
  settings: SyncSettings;
}

export async function sealSnapshot(vault: Vault, snap: Snapshot): Promise<string> {
  const sealed = await sealBytes(vault.key, `briefready-sync:${vault.id}`, await deflate(enc.encode(JSON.stringify(snap))));
  if (sealed.length > MAX_SEALED_SNAPSHOT) throw new LinkError('Too much to sync: delete some old briefs first.');
  return sealed;
}

export async function openSnapshot(vault: Vault, sealed: string): Promise<Snapshot> {
  const packed = await openBytes(vault.key, `briefready-sync:${vault.id}`, sealed);
  const stream = new Blob([packed as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const o = JSON.parse(dec.decode(new Uint8Array(await new Response(stream).arrayBuffer())));
  if (!o || o.v !== 1 || !Array.isArray(o.briefs) || typeof o.deleted !== 'object' || !o.settings) throw new LinkError('The synced copy is damaged.');
  return o as Snapshot;
}

const later = (a?: string, b?: string) => (a ?? '') >= (b ?? '');

/**
 * Merge two copies brief by brief: the later `updatedAt` wins, and a deletion wins over any copy
 * that is not newer than it. Settings: the later copy wins as a whole.
 */
export function mergeSnapshots(a: Snapshot, b: Snapshot): Snapshot {
  const deleted: Record<string, string> = { ...a.deleted };
  for (const [id, at] of Object.entries(b.deleted)) if (!deleted[id] || at > deleted[id]) deleted[id] = at;
  const byId = new Map<string, Brief>();
  for (const x of [...a.briefs, ...b.briefs]) {
    const cur = byId.get(x.id);
    if (!cur || x.updatedAt > cur.updatedAt) byId.set(x.id, x);
  }
  const briefs = [...byId.values()].filter((x) => !deleted[x.id] || x.updatedAt > deleted[x.id]).sort((x, y) => y.updatedAt.localeCompare(x.updatedAt));
  // A brief edited after it was deleted elsewhere comes back; its tombstone goes.
  for (const x of briefs) delete deleted[x.id];
  return { v: 1, briefs, deleted, settings: later(a.settings.at, b.settings.at) ? a.settings : b.settings };
}
