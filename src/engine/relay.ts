// Answer relay (docs/SENDING.md, ADR-0015); device sync builds on the same sealing (sync.ts). Everything the server keeps is sealed here,
// in the browser, with AES-256-GCM. The server sees mailbox ids and ciphertext, never a key.
//
// Relay: each brief gets a mailbox id and key derived from a secret kept on the freelancer's devices.
// The question or sign link carries both after the '#', so only the client's page and the freelancer can
// seal or open messages. A message is the same reply payload the client would otherwise send as a link.
//
// Sync: one vault per freelancer, its id and key derived from a sync secret shared between their devices
// by a link. The vault holds one sealed snapshot of the briefs and settings; devices merge brief by brief.
import { fromB64url, LinkError, toB64url, type RelayRef } from './links';

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });
const subtle = () => globalThis.crypto.subtle;

export const MAX_SEALED_MESSAGE = 48 * 1024;
const SEALED = /^s1\.[A-Za-z0-9_-]+$/;

export function randomSecret(bytes = 32): string {
  const b = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(b);
  return toB64url(b);
}

export async function digest(text: string): Promise<Uint8Array> {
  return new Uint8Array(await subtle().digest('SHA-256', enc.encode(text)));
}

async function aesKey(raw: Uint8Array): Promise<CryptoKey> {
  if (raw.length !== 32) throw new LinkError('Invalid key.');
  return subtle().importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function sealBytes(raw: Uint8Array, aad: string, plain: Uint8Array): Promise<string> {
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, await aesKey(raw), plain as BufferSource));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return 's1.' + toB64url(out);
}

export async function openBytes(raw: Uint8Array, aad: string, sealed: string): Promise<Uint8Array> {
  if (!SEALED.test(sealed)) throw new LinkError('Not a sealed message.');
  const bytes = fromB64url(sealed.slice(3));
  if (bytes.length < 12 + 16) throw new LinkError('Not a sealed message.');
  try {
    return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) as BufferSource, additionalData: enc.encode(aad) }, await aesKey(raw), bytes.subarray(12) as BufferSource));
  } catch {
    throw new LinkError('This message was not sealed for this mailbox.');
  }
}

// ── relay ──────────────────────────────────────────────────────────────────

/** Mailbox id and key for one brief, derived from the freelancer's relay secret. */
export async function relayFor(secret: string, briefId: string): Promise<RelayRef> {
  const m = toB64url((await digest(`briefready-relay-box\0${secret}\0${briefId}`)).subarray(0, 16));
  const k = toB64url(await digest(`briefready-relay-key\0${secret}\0${briefId}`));
  return { m, k };
}

/** What travels through the relay: the client's reply, encoded exactly as in a reply link. */
export interface RelayMessage {
  /** 'r' answers to questions, 'k' a sign-off decision, 'p' the client saying they paid. */
  kind: 'r' | 'k' | 'p';
  payload: string;
}

export async function sealMessage(ref: RelayRef, msg: RelayMessage): Promise<string> {
  const sealed = await sealBytes(fromB64url(ref.k), `briefready-relay:${ref.m}`, enc.encode(JSON.stringify({ k: msg.kind, p: msg.payload })));
  if (sealed.length > MAX_SEALED_MESSAGE) throw new LinkError('The reply is too large for the relay.');
  return sealed;
}

export async function openMessage(ref: RelayRef, sealed: string): Promise<RelayMessage> {
  if (sealed.length > MAX_SEALED_MESSAGE) throw new LinkError('Message too large.');
  const o = JSON.parse(dec.decode(await openBytes(fromB64url(ref.k), `briefready-relay:${ref.m}`, sealed)));
  if (!o || (o.k !== 'r' && o.k !== 'k' && o.k !== 'p') || typeof o.p !== 'string' || !/^[zj]\.[A-Za-z0-9_-]{1,16384}$/.test(o.p)) throw new LinkError('Invalid relay message.');
  return { kind: o.k, payload: o.p };
}

