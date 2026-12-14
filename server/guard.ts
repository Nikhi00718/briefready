// Request guard for the API functions (SECURITY.md T27, T28).
//
// 1. Other websites: a browser on another site may not post to our API with the visitor's browser
//    (Sec-Fetch-Site / Origin must be this site). Tools that send neither header are still limited by 2.
// 2. Shared limits: counted in Redis, so every server copy sees the same numbers. Per visitor (the IP is
//    hashed first, so no address is stored) and per site per day, so nobody can use up the speech and
//    AI quotas. If Redis is not set up or does not answer, each server copy counts in memory instead.
import { createHash } from 'node:crypto';

export interface GuardEnv {
  KV_REST_API_URL?: string;
  KV_REST_API_TOKEN?: string;
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
}

/** True when the request was made by a page on another website. */
export function crossSite(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return true;
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? new URL(request.url).host;
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

/** A short one-way name for a visitor's address, so limits never store the address itself. */
export function visitor(ip: string): string {
  return createHash('sha256').update(`briefready-visitor\0${ip}`).digest('base64url').slice(0, 16);
}

const memory = new Map<string, { n: number; until: number }>();

function memoryCount(key: string, windowSec: number, now: number): number {
  const x = memory.get(key);
  if (!x || x.until <= now) {
    if (memory.size > 20_000) memory.clear();
    memory.set(key, { n: 1, until: now + windowSec * 1000 });
    return 1;
  }
  x.n += 1;
  return x.n;
}

async function redisCount(url: string, token: string, key: string, windowSec: number, fetchImpl: typeof fetch): Promise<number> {
  const res = await fetchImpl(url.replace(/\/+$/, '') + '/pipeline', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify([
      ['INCR', key],
      ['EXPIRE', key, windowSec * 2],
    ]),
    signal: AbortSignal.timeout(1500),
  });
  if (!res.ok) throw new Error('storage');
  const r = (await res.json()) as { result?: unknown }[];
  const n = Number(r[0]?.result);
  if (!Number.isFinite(n)) throw new Error('storage');
  return n;
}

/**
 * Count one request in `bucket` and say whether it is over `max` for the current window of `windowSec`
 * seconds (fixed windows). Uses Redis when configured, memory otherwise or when Redis fails.
 */
export async function overLimit(bucket: string, max: number, windowSec: number, env: GuardEnv = process.env, fetchImpl: typeof fetch = fetch, now = Date.now()): Promise<boolean> {
  const key = `rl:${bucket}:${Math.floor(now / 1000 / windowSec)}`;
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  let n: number;
  try {
    n = url && token ? await redisCount(url, token, key, windowSec, fetchImpl) : memoryCount(key, windowSec, now);
  } catch {
    n = memoryCount(key, windowSec, now);
  }
  return n > max;
}

export interface Limit {
  /** Bucket name; `{v}` is replaced by the hashed visitor. */
  bucket: string;
  max: number;
  windowSec: number;
}

/** Check limits in order and stop at the first one that is over. Returns that limit, or null. */
export async function firstOver(limits: Limit[], ip: string, env?: GuardEnv, fetchImpl?: typeof fetch, now?: number): Promise<Limit | null> {
  const v = visitor(ip);
  for (const l of limits) if (await overLimit(l.bucket.replace('{v}', v), l.max, l.windowSec, env, fetchImpl, now)) return l;
  return null;
}

export const HOUR = 3600;
export const DAY = 86400;

/**
 * Per-endpoint limits. A whole office or college Wi-Fi can share one address, so the per-visitor numbers
 * are generous; the per-site daily caps are what protect the free speech and AI quotas.
 */
export const LIMITS = {
  transcribe: [
    { bucket: 'stt:{v}:h', max: 120, windowSec: HOUR },
    { bucket: 'stt:site:d', max: 500, windowSec: DAY },
  ],
  extract: [
    { bucket: 'ai:{v}:h', max: 100, windowSec: HOUR },
    { bucket: 'ai:site:d', max: 800, windowSec: DAY },
  ],
  // Writes only: reading a mailbox or vault is cheap and polled every minute, so it keeps the per-copy limit.
  relayPost: [{ bucket: 'relay-post:{v}:h', max: 300, windowSec: HOUR }],
  syncPut: [{ bucket: 'sync-put:{v}:h', max: 400, windowSec: HOUR }],
} satisfies Record<string, Limit[]>;

export function resetGuard() {
  memory.clear();
}

export const CROSS_SITE_ERROR = 'Requests from other websites are not accepted.';
