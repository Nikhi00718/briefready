// Sync across the freelancer's devices (docs/SENDING.md). A sync secret, shared by a link the freelancer
// opens on their other device, gives the vault id and key. Each device seals its briefs and settings,
// merges with the vault's copy brief by brief, and writes back with a version check.
// Not synced: voice notes and screenshots (they stay on the device that has them), version history,
// passkeys and the Gmail sign-in.
import { randomSecret } from '../engine/relay';
import { mergeSnapshots, openSnapshot, sealSnapshot, vaultFor, type Snapshot, type SyncSettings } from '../engine/sync';
import { CHANGED, PAYEE_KEY, RATES_KEY, SETTINGS_AT, store } from '../storage/store';
import { relaySecret, setRelaySecret } from './relay';

const SYNC_KEY = 'briefready.v1.sync';
const LAST_KEY = 'briefready.v1.syncedAt';
const NAME_KEY = 'briefready.name';

const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const set = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* ignore */
  }
};

export const syncSecret = () => get(SYNC_KEY);
export const lastSynced = () => get(LAST_KEY);

export function syncLink(secret: string): string {
  return `${location.origin}/#/sync/${secret}`;
}

let enabled: Promise<boolean> | null = null;
export function syncEnabled(): Promise<boolean> {
  enabled ??= fetch('/api/sync')
    .then((r) => (r.ok ? r.json() : { enabled: false }))
    .then((b) => Boolean(b.enabled))
    .catch(() => false);
  return enabled;
}

function parse(v: string | null): unknown {
  try {
    return v ? JSON.parse(v) : undefined;
  } catch {
    return undefined;
  }
}

function localSnapshot(): Snapshot {
  const settings: SyncSettings = {
    at: get(SETTINGS_AT) ?? '',
    ...(get(NAME_KEY) ? { name: get(NAME_KEY)! } : {}),
    ...(parse(get(RATES_KEY)) ? { rates: parse(get(RATES_KEY)) } : {}),
    ...(parse(get(PAYEE_KEY)) ? { payee: parse(get(PAYEE_KEY)) } : {}),
    ...(relaySecret(false) ? { relay: relaySecret(false)! } : {}),
  };
  return { v: 1, briefs: store.all(), deleted: store.deleted(), settings };
}

let applying = false;

/** Bring this device in line with the merged copy. */
function applyLocally(merged: Snapshot) {
  applying = true;
  try {
    const local = new Map(store.all().map((b) => [b.id, b]));
    for (const b of merged.briefs) {
      const mine = local.get(b.id);
      if (!mine || mine.updatedAt < b.updatedAt) store.save(b);
    }
    for (const id of Object.keys(merged.deleted)) if (local.has(id) && !merged.briefs.some((b) => b.id === id)) store.remove(id);
    const s = merged.settings;
    if (s.at && s.at > (get(SETTINGS_AT) ?? '')) {
      set(SETTINGS_AT, s.at);
      if (s.name !== undefined) set(NAME_KEY, s.name);
      set(RATES_KEY, s.rates === undefined ? null : JSON.stringify(s.rates));
      set(PAYEE_KEY, s.payee === undefined ? null : JSON.stringify(s.payee));
    }
    // One relay secret for all devices, so every device can collect the clients' replies.
    if (s.relay && !relaySecret(false)) setRelaySecret(s.relay);
  } finally {
    applying = false;
  }
}

/** Pull, merge, push. Retries if another device wrote in between. */
export async function syncNow(): Promise<{ ok: boolean; error?: string }> {
  const secret = syncSecret();
  if (!secret) return { ok: false, error: 'Sync is off on this device.' };
  try {
    const vault = await vaultFor(secret);
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(`/api/sync?vault=${vault.id}`);
      if (!res.ok) return { ok: false, error: 'Sync is not available right now.' };
      const { version, data } = (await res.json()) as { version: number; data: string | null };
      const local = localSnapshot();
      const remote = data ? await openSnapshot(vault, data) : null;
      const merged = remote ? mergeSnapshots(local, remote) : local;
      applyLocally(merged);
      if (remote && JSON.stringify(merged) === JSON.stringify(remote)) {
        set(LAST_KEY, new Date().toISOString());
        return { ok: true };
      }
      const put = await fetch(`/api/sync?vault=${vault.id}&version=${version}`, { method: 'PUT', headers: { 'content-type': 'text/plain' }, body: await sealSnapshot(vault, merged) });
      if (put.status === 409) continue;
      if (!put.ok) return { ok: false, error: put.status === 413 ? 'Too much to sync: delete some old briefs first.' : 'Sync is not available right now.' };
      set(LAST_KEY, new Date().toISOString());
      return { ok: true };
    }
    return { ok: false, error: 'Another device kept syncing at the same time. Try again.' };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Sync failed.' };
  }
}

/** Start sync on this device with a new secret, or join an existing one from a link. */
export function turnOn(secret = randomSecret()): string {
  set(SYNC_KEY, secret);
  return secret;
}

/** Stop syncing on this device. The copy on the server expires 90 days after its last write. */
export function turnOff() {
  set(SYNC_KEY, null);
  set(LAST_KEY, null);
}

let started = false;
/** Sync on start, shortly after each change, when the tab comes back, and every two minutes. */
export function startAutoSync(onDone?: (r: { ok: boolean; error?: string }) => void) {
  if (started) return;
  started = true;
  let timer: number | undefined;
  const run = () => {
    if (!syncSecret() || document.hidden) return;
    void syncNow().then((r) => onDone?.(r));
  };
  addEventListener(CHANGED, () => {
    if (applying) return;
    clearTimeout(timer);
    timer = window.setTimeout(run, 2500);
  });
  document.addEventListener('visibilitychange', run);
  setInterval(run, 120_000);
  run();
}
