// Request guard (SECURITY.md T27, T28): other websites are refused, limits are shared through Redis.
import { beforeEach, describe, expect, it } from 'vitest';
import { crossSite, firstOver, LIMITS, overLimit, resetGuard, visitor } from '../server/guard';
import { handleRelay, memoryKv, resetRelayLimits } from '../server/relay';
import { handleTranscribe } from '../server/transcribe';
import { handleExtract } from '../server/extract';

const SITE = 'https://briefready.test';
const req = (headers: Record<string, string>, method = 'POST') => new Request(`${SITE}/api/relay?box=${'a'.repeat(22)}`, { method, headers: { host: 'briefready.test', ...headers }, body: method === 'GET' ? undefined : 's1.' + 'x'.repeat(60) });

beforeEach(() => {
  resetGuard();
  resetRelayLimits();
});

describe('requests from other websites', () => {
  it('refuses another site, accepts this site and tools that send no browser headers', () => {
    expect(crossSite(req({ origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }))).toBe(true);
    expect(crossSite(req({ 'sec-fetch-site': 'same-site' }))).toBe(true);
    expect(crossSite(req({ origin: 'https://evil.example' }))).toBe(true);
    expect(crossSite(req({ origin: 'null' }))).toBe(true);
    expect(crossSite(req({ origin: SITE, 'sec-fetch-site': 'same-origin' }))).toBe(false);
    expect(crossSite(req({}))).toBe(false);
  });

  it('every API that writes or spends refuses them with 403', async () => {
    const evil = { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' };
    expect((await handleRelay(req(evil), memoryKv(), '1.2.3.4')).status).toBe(403);
    const audio = new Request(`${SITE}/api/transcribe`, { method: 'POST', headers: { ...evil, 'content-type': 'audio/ogg' }, body: new Uint8Array(100) });
    expect((await handleTranscribe(audio, { BRIEFREADY_STT_KEY: 'gsk_test' }, '1.2.3.4', async () => new Response('{}'))).status).toBe(403);
    const ai = new Request(`${SITE}/api/extract`, { method: 'POST', headers: { ...evil, 'content-type': 'application/json' }, body: '{"text":"hi"}' });
    expect((await handleExtract(ai, { BRIEFREADY_AI_KEY: 'gsk_test' }, '1.2.3.4', async () => '{"items":[]}')).status).toBe(403);
    // Reading stays open: browsers do not let another site read the answer anyway.
    expect((await handleRelay(req(evil, 'GET'), memoryKv(), '1.2.3.4')).status).toBe(200);
  });
});

describe('shared limits', () => {
  it('stores a hash, never the address', () => {
    expect(visitor('203.0.113.7')).toMatch(/^[A-Za-z0-9_-]{16}$/);
    expect(visitor('203.0.113.7')).not.toContain('203');
    expect(visitor('203.0.113.7')).not.toBe(visitor('203.0.113.8'));
  });

  it('counts in fixed windows and starts again in the next one', async () => {
    const t = Date.UTC(2026, 11, 13, 10, 0, 0);
    for (let i = 0; i < 3; i++) expect(await overLimit('b', 3, 3600, {}, fetch, t)).toBe(false);
    expect(await overLimit('b', 3, 3600, {}, fetch, t + 1000)).toBe(true);
    expect(await overLimit('b', 3, 3600, {}, fetch, t + 3600_000)).toBe(false);
  });

  it('uses Redis when it is set up, so every server copy sees the same count', async () => {
    const counts = new Map<string, number>();
    const sent: unknown[] = [];
    const redis = (async (_url: string, init: RequestInit) => {
      const cmds = JSON.parse(String(init.body)) as [string, string, number?][];
      sent.push(cmds);
      const n = (counts.get(cmds[0][1]) ?? 0) + 1;
      counts.set(cmds[0][1], n);
      return new Response(JSON.stringify([{ result: n }, { result: 1 }]));
    }) as typeof fetch;
    const env = { KV_REST_API_URL: 'https://kv.example', KV_REST_API_TOKEN: 't' };
    const t = Date.UTC(2026, 11, 13);
    expect(await firstOver(LIMITS.transcribe, '9.9.9.9', env, redis, t)).toBeNull();
    expect(JSON.stringify(sent[0])).not.toContain('9.9.9.9');
    // The whole site's daily budget runs out even when the requests come from many addresses.
    counts.set(`rl:stt:site:d:${Math.floor(t / 1000 / 86400)}`, 500);
    expect((await firstOver(LIMITS.transcribe, '8.8.8.8', env, redis, t))?.bucket).toBe('stt:site:d');
  });

  it('falls back to counting in memory when Redis fails', async () => {
    const down = (async () => new Response('nope', { status: 500 })) as unknown as typeof fetch;
    const env = { KV_REST_API_URL: 'https://kv.example', KV_REST_API_TOKEN: 't' };
    for (let i = 0; i < 2; i++) expect(await overLimit('c', 2, 60, env, down)).toBe(false);
    expect(await overLimit('c', 2, 60, env, down)).toBe(true);
  });

  it('a script posting to the relay is stopped', async () => {
    const kv = memoryKv();
    const statuses = [];
    for (let i = 0; i < 25; i++) statuses.push((await handleRelay(req({}), kv, '5.5.5.5')).status);
    expect(statuses.slice(0, 20).every((s) => s === 204)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
  });
});
