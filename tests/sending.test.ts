// Hands-free sending (docs/SENDING.md, ADR-0015): the sealed answer relay, device sync, Gmail sign-in,
// and passkey approval of every email. The headline guarantee is tested directly: no email reaches
// Gmail without a passkey signature over its exact text.
import { beforeEach, describe, expect, it } from 'vitest';
import { analyze, encodePayload, shareRound, signReply, validateQuestionPayload, validateSignRequest, fromB64url, toB64url } from '../src/engine';
import { createSignoff } from '../src/engine/signoff';
import { buildMime, draftApproved, emailChallenge, MAX_MAILTO, recordEmail, sendApproved, verifyApproval, type Approval, type Email, type PasskeyRecord } from '../src/engine/mail';
import { openMessage, randomSecret, relayFor, sealMessage } from '../src/engine/relay';
import { mergeSnapshots, openSnapshot, sealSnapshot, vaultFor, type Snapshot } from '../src/engine/sync';
import { handleGmail, resetGmailLimits } from '../server/gmail';
import { handleRelay, handleSync, MAX_BOX, memoryKv, resetRelayLimits, upstashKv } from '../server/relay';
import { LocalBriefStore, memoryStorage } from '../src/storage/store';

const bakery = () => analyze({ text: 'I need a website for my bakery with online ordering. Budget around 25k.', clientName: 'Asha', freelancerName: 'Nikhil' });
const relayReq = (path: string, init?: RequestInit) => new Request(`https://briefready.test${path}`, init);

describe('answer relay: sealing', () => {
  it('derives one private mailbox per brief from the secret', async () => {
    const s = randomSecret();
    const a = await relayFor(s, 'b_1');
    expect(a.m).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(a.k).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await relayFor(s, 'b_1')).toEqual(a);
    expect((await relayFor(s, 'b_2')).m).not.toBe(a.m);
    expect((await relayFor(randomSecret(), 'b_1')).k).not.toBe(a.k);
  });

  it('only the key holder can open a message, and only in its own mailbox', async () => {
    const ref = await relayFor(randomSecret(), 'b_1');
    const sealed = await sealMessage(ref, { kind: 'r', payload: 'z.abc' });
    expect(sealed).toMatch(/^s1\./);
    expect(sealed).not.toContain('abc');
    expect(await openMessage(ref, sealed)).toEqual({ kind: 'r', payload: 'z.abc' });
    await expect(openMessage(await relayFor(randomSecret(), 'b_1'), sealed)).rejects.toThrow();
    await expect(openMessage({ m: (await relayFor(randomSecret(), 'x')).m, k: ref.k }, sealed)).rejects.toThrow(); // moved to another mailbox
    const bytes = fromB64url(sealed.slice(3));
    bytes[20] ^= 1;
    await expect(openMessage(ref, 's1.' + toB64url(bytes))).rejects.toThrow();
  });

  it('question and sign links carry the mailbox, and a damaged one is refused', async () => {
    const { payload } = shareRound(bakery());
    const x = await relayFor(randomSecret(), payload.b);
    expect(validateQuestionPayload({ ...payload, x }).x).toEqual(x);
    expect(() => validateQuestionPayload({ ...payload, x: { m: 'short', k: x.k } })).toThrow();
    const { request: req } = createSignoff(bakery(), {});
    expect(validateSignRequest(JSON.parse(JSON.stringify({ ...req, x }))).x).toEqual(x);
    // The relay adds nothing to the signed text: the fingerprint check is unchanged.
    expect(() => validateSignRequest({ ...req, x, d: req.d + ' ' })).toThrow(/changed/);
  });

  it('a relayed sign-off is the same reply payload as the link', async () => {
    const { request: req } = createSignoff(bakery(), {});
    const ref = await relayFor(randomSecret(), req.b);
    const encoded = await encodePayload(signReply(req, 'approve', 'Asha'));
    const msg = await openMessage(ref, await sealMessage(ref, { kind: 'k', payload: encoded }));
    expect(msg.payload).toBe(encoded);
  });
});

describe('answer relay: server', () => {
  beforeEach(() => resetRelayLimits());
  it('is off without storage, on with it', async () => {
    expect(await (await handleRelay(relayReq('/api/relay'), null, '1')).json()).toEqual({ enabled: false });
    expect(await (await handleRelay(relayReq('/api/relay'), memoryKv(), '1')).json()).toEqual({ enabled: true });
    expect((await handleRelay(relayReq('/api/relay?box=aaaaaaaaaaaaaaaaaaaaaa'), null, '1')).status).toBe(503);
  });

  it('stores sealed messages only, per mailbox, capped and expiring after 14 days', async () => {
    let now = Date.now();
    const kv = memoryKv(() => now);
    const ref = await relayFor(randomSecret(), 'b_1');
    const sealed = await sealMessage(ref, { kind: 'r', payload: 'z.abc' });
    const post = (body: string, box = ref.m, ip = '1') => handleRelay(relayReq(`/api/relay?box=${box}`, { method: 'POST', body }), kv, ip);
    expect((await post(sealed)).status).toBe(204);
    expect(await (await handleRelay(relayReq(`/api/relay?box=${ref.m}`), kv, '1')).json()).toEqual({ messages: [sealed] });
    expect((await post('{"answers":"plain text"}')).status).toBe(400);
    expect((await post(sealed, 'bad box')).status).toBe(400);
    expect((await post('s1.' + 'A'.repeat(60_000))).status).toBe(413);
    for (let i = 0; i < MAX_BOX + 5; i++) await post(sealed, ref.m, `ip${i}`);
    expect(((await (await handleRelay(relayReq(`/api/relay?box=${ref.m}`), kv, '1')).json()) as { messages: string[] }).messages).toHaveLength(MAX_BOX);
    now += 15 * 864e5;
    expect(await (await handleRelay(relayReq(`/api/relay?box=${ref.m}`), kv, '1')).json()).toEqual({ messages: [] });
  });

  it('rate-limits posting per address', async () => {
    const kv = memoryKv();
    const ref = await relayFor(randomSecret(), 'b_1');
    const sealed = await sealMessage(ref, { kind: 'r', payload: 'z.abc' });
    for (let i = 0; i < 20; i++) await handleRelay(relayReq(`/api/relay?box=${ref.m}`, { method: 'POST', body: sealed }), kv, '9');
    expect((await handleRelay(relayReq(`/api/relay?box=${ref.m}`, { method: 'POST', body: sealed }), kv, '9')).status).toBe(429);
  });
});

describe('device sync', () => {
  const snap = (briefs: Snapshot['briefs'], deleted: Record<string, string> = {}, at = ''): Snapshot => ({ v: 1, briefs, deleted, settings: { at } });
  const at = (b: ReturnType<typeof bakery>, iso: string, title = b.title) => ({ ...b, updatedAt: iso, title });

  it('seals a snapshot that only the same secret opens', async () => {
    const secret = randomSecret();
    const v = await vaultFor(secret);
    expect(v.id).toMatch(/^[A-Za-z0-9_-]{32}$/);
    const sealed = await sealSnapshot(v, snap([bakery()]));
    expect(sealed).not.toContain('bakery');
    expect((await openSnapshot(v, sealed)).briefs[0].original).toContain('bakery');
    await expect(openSnapshot(await vaultFor(randomSecret()), sealed)).rejects.toThrow();
    await expect(vaultFor('too-short')).rejects.toThrow();
  });

  it('merges brief by brief: the later edit wins, a deletion wins over older copies, a later edit brings it back', () => {
    const b = bakery();
    const old = at(b, '2026-12-01T10:00:00.000Z', 'Old title');
    const newer = at(b, '2026-12-02T10:00:00.000Z', 'New title');
    expect(mergeSnapshots(snap([old]), snap([newer])).briefs[0].title).toBe('New title');
    expect(mergeSnapshots(snap([newer]), snap([old])).briefs[0].title).toBe('New title');
    const gone = mergeSnapshots(snap([old]), snap([], { [b.id]: '2026-12-01T12:00:00.000Z' }));
    expect(gone.briefs).toHaveLength(0);
    expect(gone.deleted[b.id]).toBeDefined();
    const back = mergeSnapshots(snap([newer]), snap([], { [b.id]: '2026-12-01T12:00:00.000Z' }));
    expect(back.briefs[0].title).toBe('New title');
    expect(back.deleted[b.id]).toBeUndefined();
  });

  it('keeps the later settings as a whole', () => {
    const a = { ...snap([]), settings: { at: '2026-12-02', name: 'Nikhil V' } };
    const b = { ...snap([]), settings: { at: '2026-12-01', name: 'Old name' } };
    expect(mergeSnapshots(a, b).settings.name).toBe('Nikhil V');
    expect(mergeSnapshots(b, a).settings.name).toBe('Nikhil V');
  });

  it('server: versions protect against two devices writing at once; size and expiry capped', async () => {
    let now = Date.now();
    const kv = memoryKv(() => now);
    const v = await vaultFor(randomSecret());
    const sealed = await sealSnapshot(v, snap([bakery()]));
    const get = async () => (await handleSync(relayReq(`/api/sync?vault=${v.id}`), kv, '1')).json();
    const put = (version: number, body = sealed) => handleSync(relayReq(`/api/sync?vault=${v.id}&version=${version}`, { method: 'PUT', body }), kv, '1');
    expect(await get()).toEqual({ version: 0, data: null });
    expect(await (await put(0)).json()).toEqual({ version: 1 });
    const stale = await put(0);
    expect(stale.status).toBe(409);
    expect((await stale.json()).version).toBe(1);
    expect((await put(1)).status).toBe(200);
    expect((await put(2, 'not sealed')).status).toBe(400);
    expect((await put(2, 's1.' + 'A'.repeat(950_000))).status).toBe(413);
    now += 91 * 864e5;
    expect(await get()).toEqual({ version: 0, data: null });
  });

  it('Upstash storage: list pipeline with cap and expiry, compare-and-set by script, token sent', async () => {
    const calls: { url: string; body: unknown; auth: string | null }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)), auth: new Headers(init.headers).get('authorization') });
      const body = JSON.parse(String(init.body));
      const result = body[0] === 'EVAL' ? -1 : body[0] === 'LRANGE' ? ['s1.x'] : null;
      return new Response(JSON.stringify(Array.isArray(body[0]) ? body.map(() => ({ result: null })) : { result }));
    }) as unknown as typeof fetch;
    const kv = upstashKv('https://up.example/', 'tok', fake);
    await kv.push('relay:x', 's1.y', 50, 100);
    expect(calls[0]).toMatchObject({ url: 'https://up.example/pipeline', auth: 'Bearer tok', body: [['RPUSH', 'relay:x', 's1.y'], ['LTRIM', 'relay:x', -50, -1], ['EXPIRE', 'relay:x', 100]] });
    expect(await kv.list('relay:x')).toEqual(['s1.x']);
    expect(await kv.writeIf('sync:v', 's1.z', 3, 100)).toBeNull();
    expect((calls.at(-1)!.body as unknown[]).slice(0, 2)).toEqual(['EVAL', expect.stringContaining("redis.call('SET'")]);
  });

  it('the store remembers deletions for sync, and wipe forgets them', () => {
    const s = new LocalBriefStore(memoryStorage());
    const b = bakery();
    s.save(b);
    expect(s.all().map((x) => x.id)).toEqual([b.id]);
    s.remove(b.id);
    expect(Object.keys(s.deleted())).toEqual([b.id]);
    s.wipe();
    expect(s.deleted()).toEqual({});
  });
});

// ── passkeys and Gmail ─────────────────────────────────────────────────────

const ORIGIN = 'https://briefready.test';
const RP = 'briefready.test';
const enc = new TextEncoder();
const sha = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource));

/** WebCrypto gives r‖s; authenticators send DER. */
function rawToDer(raw: Uint8Array): Uint8Array {
  const int = (v: Uint8Array) => {
    let i = 0;
    while (i < v.length - 1 && v[i] === 0) i++;
    let x = v.subarray(i);
    if (x[0] & 0x80) x = Uint8Array.of(0, ...x);
    return Uint8Array.of(0x02, x.length, ...x);
  };
  const r = int(raw.subarray(0, 32));
  const s = int(raw.subarray(32));
  return Uint8Array.of(0x30, r.length + s.length, ...r, ...s);
}

async function authenticator(alg: -7 | -257 = -7) {
  const pair =
    alg === -7
      ? await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
      : await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const key: PasskeyRecord = { id: toB64url(crypto.getRandomValues(new Uint8Array(16))), alg, spki: toB64url(new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey))), rpId: RP, createdAt: '2026-12-09' };
  /** What navigator.credentials.get would return for this email. */
  const approve = async (e: Email, o: { origin?: string; rpId?: string; flags?: number; challenge?: Uint8Array } = {}): Promise<Approval> => {
    const clientData = enc.encode(JSON.stringify({ type: 'webauthn.get', challenge: toB64url(o.challenge ?? (await emailChallenge(e))), origin: o.origin ?? ORIGIN }));
    const auth = new Uint8Array(37);
    auth.set(await sha(enc.encode(o.rpId ?? RP)));
    auth[32] = o.flags ?? 0x05;
    const signed = new Uint8Array([...auth, ...(await sha(clientData))]);
    const sig = new Uint8Array(alg === -7 ? await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, signed) : await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, signed));
    return { credId: key.id, authenticatorData: toB64url(auth), clientDataJSON: toB64url(clientData), signature: toB64url(alg === -7 ? rawToDer(sig) : sig) };
  };
  return { key, approve };
}

const email: Email = { to: 'asha@example.com', subject: 'Questions about "Bakery website"', body: 'Hi Asha! Five quick taps: https://briefready.test/#/a/z.abc' };

describe('passkey approval', () => {
  it('accepts a signature over this exact email (ES256 and RS256)', async () => {
    for (const alg of [-7, -257] as const) {
      const { key, approve } = await authenticator(alg);
      const r = await verifyApproval(email, await approve(email), key, ORIGIN);
      expect(r).toMatchObject({ ok: true });
    }
  });

  it('refuses an edited email, another site, another passkey, or no user verification', async () => {
    const { key, approve } = await authenticator();
    const a = await approve(email);
    expect(await verifyApproval({ ...email, body: email.body + '!' }, a, key, ORIGIN)).toMatchObject({ ok: false, reason: expect.stringMatching(/different email/) });
    expect(await verifyApproval({ ...email, to: 'other@example.com' }, a, key, ORIGIN)).toMatchObject({ ok: false });
    expect(await verifyApproval(email, await approve(email, { origin: 'https://evil.test' }), key, ORIGIN)).toMatchObject({ ok: false, reason: expect.stringMatching(/another site/) });
    expect(await verifyApproval(email, await approve(email, { rpId: 'evil.test' }), key, ORIGIN)).toMatchObject({ ok: false });
    expect(await verifyApproval(email, await approve(email, { flags: 0x01 }), key, ORIGIN)).toMatchObject({ ok: false, reason: expect.stringMatching(/verify you/) });
    const other = await authenticator();
    expect(await verifyApproval(email, a, other.key, ORIGIN)).toMatchObject({ ok: false });
    expect(await verifyApproval(email, { ...a, credId: other.key.id }, other.key, ORIGIN)).toMatchObject({ ok: false, reason: expect.stringMatching(/does not match/) });
    const forged = fromB64url(a.signature);
    forged[forged.length - 1] ^= 1;
    expect(await verifyApproval(email, { ...a, signature: toB64url(forged) }, key, ORIGIN)).toMatchObject({ ok: false });
  });

  it('no email reaches Gmail without a valid approval of its exact text', async () => {
    const { key, approve } = await authenticator();
    const sent: RequestInit[] = [];
    const gmail = (async (_u: string, init: RequestInit) => {
      sent.push(init);
      return new Response(JSON.stringify({ id: 'm1' }));
    }) as unknown as typeof fetch;
    const good = await approve(email);
    for (const bad of [
      { e: { ...email, body: 'Different text' }, a: good },
      { e: email, a: await approve(email, { flags: 0x01 }) },
      { e: email, a: await approve(email, { origin: 'https://evil.test' }) },
      { e: email, a: { ...good, signature: good.authenticatorData } },
    ]) {
      await expect(sendApproved(bad.e, bad.a, key, ORIGIN, 'token', gmail)).rejects.toThrow();
    }
    expect(sent).toHaveLength(0);
    const ok = await sendApproved(email, good, key, ORIGIN, 'token', gmail);
    expect(ok).toMatchObject({ id: 'm1', fingerprint: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(sent).toHaveLength(1);
    expect(new Headers(sent[0].headers).get('authorization')).toBe('Bearer token');
    const mime = new TextDecoder().decode(fromB64url(JSON.parse(String(sent[0].body)).raw));
    expect(mime).toContain('To: asha@example.com');
    expect(atob(mime.split('\r\n\r\n')[1].replace(/\r\n/g, ''))).toBe(email.body);
  });

  it('opens a mail-app draft only for the exact approved text', async () => {
    const { key, approve } = await authenticator();
    const good = await approve(email);
    await expect(draftApproved({ ...email, body: 'Different text' }, good, key, ORIGIN)).rejects.toThrow(/different email/);
    await expect(draftApproved(email, await approve(email, { flags: 0x01 }), key, ORIGIN)).rejects.toThrow();
    const d = await draftApproved(email, good, key, ORIGIN);
    expect(d.paste).toBe(false);
    const u = new URL(d.href);
    expect(u.pathname).toBe('asha@example.com');
    expect(u.searchParams.get('subject')).toBe(email.subject);
    expect(u.searchParams.get('body')).toBe(email.body); // the link keeps its "#" part
    expect(u.hash).toBe('');
  });

  it('never cuts a long client link: the draft has no body and asks to paste', async () => {
    const { key, approve } = await authenticator();
    const long = { ...email, body: `Please sign: https://briefready.test/#/s/z.${'A'.repeat(4000)}` };
    const d = await draftApproved(long, await approve(long), key, ORIGIN);
    expect(d.paste).toBe(true);
    expect(d.href.length).toBeLessThanOrEqual(MAX_MAILTO);
    expect(new URL(d.href).searchParams.has('body')).toBe(false);
  });

  it('an email opened in the mail app is not recorded as sent', () => {
    const b = recordEmail(bakery(), { at: '2026-12-12T10:00:00.000Z', to: 'asha@example.com', subject: 's', fingerprint: 'f'.repeat(64), kind: 'reminder', via: 'mail-app' });
    expect(b.trace.at(-1)!.text).toMatch(/opened in your mail app; you press Send there/);
    expect(b.trace.at(-1)!.text).not.toMatch(/Emailed/);
  });

  it('builds a safe message: UTF-8 subject, no header injection', () => {
    const mime = buildMime({ to: 'asha@example.com', subject: 'नमस्ते\r\nBcc: x@evil.test', body: 'Hindi: धन्यवाद' });
    expect(mime).not.toMatch(/^Bcc:/m);
    expect(mime).toMatch(/^Subject: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/m);
    expect(() => buildMime({ to: 'asha@example.com\r\nBcc: x@evil.test', subject: 's', body: 'b' })).toThrow();
    expect(() => buildMime({ to: 'a@b.com, c@d.com', subject: 's', body: 'b' })).toThrow();
  });

  it('records what was sent and remembers the address', () => {
    const b = recordEmail(bakery(), { at: '2026-12-09T10:00:00.000Z', to: 'asha@example.com', subject: 's', fingerprint: 'f'.repeat(64), kind: 'questions round 1' });
    expect(b.clientEmail).toBe('asha@example.com');
    expect(b.emails).toHaveLength(1);
    expect(b.trace.at(-1)!.text).toMatch(/approved with your passkey/);
  });
});

describe('Gmail sign-in endpoint', () => {
  beforeEach(() => resetGmailLimits());
  const env = { BRIEFREADY_GOOGLE_CLIENT_ID: 'client.apps.googleusercontent.com', BRIEFREADY_GOOGLE_CLIENT_SECRET: 'secret-not-real' };
  const post = (body: unknown, origin = ORIGIN) =>
    new Request(`${ORIGIN}/api/gmail`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) });
  const good = { code: '4/0AbCdEf-ghIJ', verifier: 'v'.repeat(64), redirectUri: `${ORIGIN}/` };

  it('says whether it is on and gives the public client id, never the secret', async () => {
    expect(await (await handleGmail(new Request(`${ORIGIN}/api/gmail`), {}, '1')).json()).toEqual({ enabled: false });
    const on = await (await handleGmail(new Request(`${ORIGIN}/api/gmail`), env, '1')).text();
    expect(on).toContain('client.apps.googleusercontent.com');
    expect(on).toContain('gmail.send');
    expect(on).not.toContain('secret-not-real');
  });

  it('only redirects back to this site, and checks the code and verifier', async () => {
    const never = (async () => {
      throw new Error('should not call Google');
    }) as unknown as typeof fetch;
    expect((await handleGmail(post({ ...good, redirectUri: 'https://evil.test/' }), env, '1', never)).status).toBe(400);
    expect((await handleGmail(post({ ...good, redirectUri: `${ORIGIN}/b/1` }), env, '1', never)).status).toBe(400);
    expect((await handleGmail(post(good, 'https://evil.test'), env, '1', never)).status).toBe(400);
    expect((await handleGmail(post({ ...good, code: 'a b' }), env, '1', never)).status).toBe(400);
    expect((await handleGmail(post({ ...good, verifier: 'short' }), env, '1', never)).status).toBe(400);
  });

  it('exchanges the code with the secret and returns only a short-lived send token', async () => {
    let form: URLSearchParams | null = null;
    const google = (async (_u: string, init: RequestInit) => {
      form = new URLSearchParams(String(init.body));
      return new Response(JSON.stringify({ access_token: 'ya29.token', expires_in: 3599, refresh_token: 'never-returned', scope: 'https://www.googleapis.com/auth/gmail.send' }));
    }) as unknown as typeof fetch;
    const res = await handleGmail(post(good), env, '1', google);
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(JSON.parse(text)).toEqual({ accessToken: 'ya29.token', expiresIn: 3599 });
    expect(text).not.toContain('never-returned');
    expect(text).not.toContain('secret-not-real');
    expect(form!.get('client_secret')).toBe('secret-not-real');
    expect(form!.get('code_verifier')).toBe(good.verifier);
    expect(form!.get('redirect_uri')).toBe(`${ORIGIN}/`);
  });

  it('refuses a token without the send permission, hides Google errors, and rate-limits', async () => {
    const noScope = (async () => new Response(JSON.stringify({ access_token: 't', scope: 'openid' }))) as unknown as typeof fetch;
    expect((await handleGmail(post(good), env, '2', noScope)).status).toBe(403);
    const fails = (async () => new Response('{"error":"invalid_grant","detail":"secret-not-real"}', { status: 400 })) as unknown as typeof fetch;
    const res = await handleGmail(post(good), env, '3', fails);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('invalid_grant');
    for (let i = 0; i < 10; i++) await handleGmail(post(good), env, '4', fails);
    expect((await handleGmail(post(good), env, '4', fails)).status).toBe(429);
  });
});
