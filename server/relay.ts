// Answer relay and device sync storage (docs/SENDING.md, ADR-0015). Web-standard Request → Response
// handlers used by the Vercel functions and the dev server.
//
// The server stores only what the browsers sealed: mailbox and vault ids (random-looking, derived from
// secrets it never sees) and AES-GCM ciphertext. It cannot read answers or briefs, and it cannot forge a
// message the freelancer's app will accept.
//
// Storage: Upstash Redis over its REST API (what Vercel's Upstash integration provides), with
// KV_REST_API_URL / KV_REST_API_TOKEN or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN. Off without them.
//
// Security (SECURITY.md T24, T25): fixed id formats, sealed-text format and size caps, per-IP rate
// limits, mailbox length cap, expiry (relay 14 days, sync 90 days after the last write), compare-and-set
// versions for sync, generic errors, no logging of bodies.

import { crossSite, CROSS_SITE_ERROR, firstOver, LIMITS, resetGuard } from './guard.js';
export interface KvEnv {
  KV_REST_API_URL?: string;
  KV_REST_API_TOKEN?: string;
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
}

export interface Kv {
  /** Append to a list, keep the last `max`, and (re)set its expiry. */
  push(key: string, value: string, max: number, ttl: number): Promise<void>;
  list(key: string): Promise<string[]>;
  /** Current value and version (0 when missing). */
  read(key: string): Promise<{ version: number; value: string | null }>;
  /** Write only if the stored version is still `expect`; returns the new version or null. */
  writeIf(key: string, value: string, expect: number, ttl: number): Promise<number | null>;
}

export const RELAY_TTL = 14 * 24 * 3600;
export const SYNC_TTL = 90 * 24 * 3600;
export const MAX_BOX = 50;
const MAX_MESSAGE = 48 * 1024;
const MAX_SNAPSHOT = 900 * 1024;
const BOX = /^[A-Za-z0-9_-]{22}$/;
const VAULT = /^[A-Za-z0-9_-]{32}$/;
const SEALED = /^s1\.[A-Za-z0-9_-]{40,}$/;

// ── storage ────────────────────────────────────────────────────────────────

/** In-memory storage for the dev server and tests (with expiry). */
export function memoryKv(clock: () => number = Date.now): Kv {
  const lists = new Map<string, { items: string[]; until: number }>();
  const values = new Map<string, { value: string; version: number; until: number }>();
  const live = <T extends { until: number }>(m: Map<string, T>, k: string) => {
    const x = m.get(k);
    if (x && x.until <= clock()) m.delete(k);
    return m.get(k);
  };
  return {
    async push(key, value, max, ttl) {
      const items = [...(live(lists, key)?.items ?? []), value].slice(-max);
      lists.set(key, { items, until: clock() + ttl * 1000 });
    },
    async list(key) {
      return [...(live(lists, key)?.items ?? [])];
    },
    async read(key) {
      const x = live(values, key);
      return x ? { version: x.version, value: x.value } : { version: 0, value: null };
    },
    async writeIf(key, value, expect, ttl) {
      const cur = live(values, key)?.version ?? 0;
      if (cur !== expect) return null;
      values.set(key, { value, version: cur + 1, until: clock() + ttl * 1000 });
      return cur + 1;
    },
  };
}

// Version and value are separate keys so the compare-and-set script needs no JSON parsing.
const CAS = `local v = tonumber(redis.call('GET', KEYS[2]) or '0')
if v ~= tonumber(ARGV[2]) then return -1 end
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[3])
redis.call('SET', KEYS[2], v + 1, 'EX', ARGV[3])
return v + 1`;

/** Upstash Redis REST API. */
export function upstashKv(url: string, token: string, fetchImpl: typeof fetch = fetch): Kv {
  const base = url.replace(/\/+$/, '');
  const call = async (path: string, body: unknown) => {
    const res = await fetchImpl(base + path, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error('storage');
    return res.json();
  };
  const one = async (cmd: (string | number)[]) => ((await call('', cmd)) as { result: unknown }).result;
  return {
    async push(key, value, max, ttl) {
      await call('/pipeline', [
        ['RPUSH', key, value],
        ['LTRIM', key, -max, -1],
        ['EXPIRE', key, ttl],
      ]);
    },
    async list(key) {
      const r = await one(['LRANGE', key, 0, -1]);
      return Array.isArray(r) ? r.filter((x): x is string => typeof x === 'string') : [];
    },
    async read(key) {
      const r = (await call('/pipeline', [
        ['GET', `${key}:v`],
        ['GET', key],
      ])) as { result: unknown }[];
      const version = Number(r[0]?.result ?? 0) || 0;
      const value = typeof r[1]?.result === 'string' ? (r[1].result as string) : null;
      return { version: value === null ? 0 : version, value };
    },
    async writeIf(key, value, expect, ttl) {
      const r = Number(await one(['EVAL', CAS, 2, key, `${key}:v`, value, expect, ttl]));
      return r > 0 ? r : null;
    },
  };
}

export function kvFromEnv(env: KvEnv, fetchImpl: typeof fetch = fetch): Kv | null {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? upstashKv(url, token, fetchImpl) : null;
}

// ── shared helpers ─────────────────────────────────────────────────────────

const hits = new Map<string, number[]>();
export function limited(bucket: string, max: number, now = Date.now()): boolean {
  const recent = (hits.get(bucket) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(bucket, recent);
  if (hits.size > 10_000) hits.clear();
  return recent.length > max;
}
export function resetRelayLimits() {
  hits.clear();
  resetGuard();
}

function json(body: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}

async function readBody(request: Request, max: number): Promise<string | null> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > max + 16) return null;
  const text = await request.text();
  return text.length > max ? null : text.trim();
}

// ── relay ──────────────────────────────────────────────────────────────────

/**
 * GET /api/relay → { enabled }; GET /api/relay?box=… → { messages: [...] };
 * POST /api/relay?box=… with a sealed message as text → 204.
 */
export async function handleRelay(request: Request, kv: Kv | null, ip: string): Promise<Response> {
  const box = new URL(request.url).searchParams.get('box');
  if (request.method === 'GET' && box === null) return json({ enabled: Boolean(kv) });
  if (!kv) return json({ error: 'The answer relay is not switched on for this site.' }, 503);
  if (!box || !BOX.test(box)) return json({ error: 'Invalid mailbox.' }, 400);
  const key = `relay:${box}`;
  try {
    if (request.method === 'GET') {
      if (limited(`relay-get:${ip}`, 120)) return json({ error: 'Too many requests. Try again in a minute.' }, 429);
      return json({ messages: await kv.list(key) });
    }
    if (request.method === 'POST') {
      if (crossSite(request)) return json({ error: CROSS_SITE_ERROR }, 403);
      if (limited(`relay-post:${ip}`, 20) || (await firstOver(LIMITS.relayPost, ip))) return json({ error: 'Too many requests. Try again in a minute.' }, 429);
      const body = await readBody(request, MAX_MESSAGE);
      if (body === null) return json({ error: 'Too large.' }, 413);
      if (!SEALED.test(body)) return json({ error: 'Send a sealed message.' }, 400);
      await kv.push(key, body, MAX_BOX, RELAY_TTL);
      return json(null, 204);
    }
    return json({ error: 'Method not allowed.' }, 405);
  } catch {
    return json({ error: 'The relay is not available right now.' }, 502);
  }
}

// ── sync ───────────────────────────────────────────────────────────────────

/**
 * GET /api/sync?vault=… → { version, data };
 * PUT /api/sync?vault=…&version=N with the sealed snapshot → { version } or 409 { version } if another
 * device wrote first (merge and retry).
 */
export async function handleSync(request: Request, kv: Kv | null, ip: string): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const vault = params.get('vault');
  if (request.method === 'GET' && vault === null) return json({ enabled: Boolean(kv) });
  if (!kv) return json({ error: 'Sync is not switched on for this site.' }, 503);
  if (!vault || !VAULT.test(vault)) return json({ error: 'Invalid sync id.' }, 400);
  const key = `sync:${vault}`;
  try {
    if (request.method === 'GET') {
      if (limited(`sync-get:${ip}`, 60)) return json({ error: 'Too many requests. Try again in a minute.' }, 429);
      const { version, value } = await kv.read(key);
      return json({ version, data: value });
    }
    if (request.method === 'PUT') {
      if (crossSite(request)) return json({ error: CROSS_SITE_ERROR }, 403);
      if (limited(`sync-put:${ip}`, 30) || (await firstOver(LIMITS.syncPut, ip))) return json({ error: 'Too many requests. Try again in a minute.' }, 429);
      const expect = Number(params.get('version'));
      if (!Number.isInteger(expect) || expect < 0) return json({ error: 'Missing version.' }, 400);
      const body = await readBody(request, MAX_SNAPSHOT);
      if (body === null) return json({ error: 'Too much to sync.' }, 413);
      if (!SEALED.test(body)) return json({ error: 'Send a sealed snapshot.' }, 400);
      const version = await kv.writeIf(key, body, expect, SYNC_TTL);
      if (version === null) return json({ error: 'Another device synced first.', version: (await kv.read(key)).version }, 409);
      return json({ version });
    }
    return json({ error: 'Method not allowed.' }, 405);
  } catch {
    return json({ error: 'Sync is not available right now.' }, 502);
  }
}
