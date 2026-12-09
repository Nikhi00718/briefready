// Answer links (FR-16 … FR-21, ADR-0003). Question sets and replies travel in the
// URL fragment (after '#'), which browsers never send to servers. Payloads are
// untrusted input: size-capped before decoding, inflation-capped, validated field
// by field, and only ever rendered as text.

import { isLang, type Lang } from './i18n';

export interface LinkQuestion {
  i: string;
  t: string;
  o: string[];
  m?: 1;
  /** The question in the client's language (docs/LANGUAGES.md). */
  tl?: string;
  /** The options in the client's language, same order as `o`; the reply still carries `o`. */
  ol?: string[];
}

export interface QuestionPayload {
  v: 1;
  b: string;
  r: number;
  n: string;
  e: number;
  t: string;
  g: string;
  f?: string;
  q: LinkQuestion[];
  /** The client's language, when not English; `tt` and `gl` are the title and greeting in it. */
  l?: Lang;
  tt?: string;
  gl?: string;
  /** Answer relay (docs/SENDING.md): mailbox and key, so the reply arrives without a link sent back. */
  x?: RelayRef;
}

/** A private mailbox on the answer relay and the key that seals messages to it. Lives only in the fragment. */
export interface RelayRef {
  m: string;
  k: string;
}

export const RELAY_BOX = /^[A-Za-z0-9_-]{22}$/;
export const RELAY_KEY = /^[A-Za-z0-9_-]{43}$/;

export function relayRef(v: unknown): RelayRef {
  const o = obj(v);
  return { m: id(o.m, 'relay', RELAY_BOX), k: id(o.k, 'relay key', RELAY_KEY) };
}

export interface ReplyPayload {
  v: 1;
  b: string;
  r: number;
  n: string;
  at: number;
  a: { i: string; v: string }[];
}

export const MAX_ENCODED = 16 * 1024;
export const MAX_DECODED = 64 * 1024;

export class LinkError extends Error {}

// ── base64url ──────────────────────────────────────────────────────────────
export function toB64url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64url(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new LinkError('The link is damaged (bad characters).');
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ── compression ────────────────────────────────────────────────────────────
const hasCompression = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

export async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_DECODED) {
      await reader.cancel();
      throw new LinkError('The link is too large.');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

export async function encodePayload(obj: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  if (hasCompression()) return 'z.' + toB64url(await deflate(bytes));
  return 'j.' + toB64url(bytes);
}

export async function decodePayload(s: string): Promise<unknown> {
  const str = decodeURIComponent(s.trim());
  if (str.length > MAX_ENCODED) throw new LinkError('The link is too large.');
  const [prefix, body] = [str.slice(0, 2), str.slice(2)];
  let bytes: Uint8Array;
  if (prefix === 'z.') {
    if (!hasCompression()) throw new LinkError('This browser cannot open compressed links; please update it.');
    try {
      bytes = await inflate(fromB64url(body));
    } catch (e) {
      if (e instanceof LinkError) throw e;
      throw new LinkError('The link is damaged.');
    }
  } else if (prefix === 'j.') {
    bytes = fromB64url(body);
    if (bytes.length > MAX_DECODED) throw new LinkError('The link is too large.');
  } else {
    throw new LinkError('This is not a BriefReady link.');
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new LinkError('The link is damaged.');
  }
}

// ── validation ─────────────────────────────────────────────────────────────
export const ID = /^[A-Za-z0-9_-]{1,40}$/;
export const NONCE = /^[A-Za-z0-9_-]{16,64}$/;

export function str(v: unknown, max: number, field: string, allowEmpty = false): string {
  if (typeof v !== 'string') throw new LinkError(`Invalid link (${field}).`);
  const t = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩]/g, '');
  if (!allowEmpty && !t.trim()) throw new LinkError(`Invalid link (${field}).`);
  if (t.length > max) throw new LinkError(`Invalid link (${field} too long).`);
  return t;
}

export function int(v: unknown, min: number, max: number, field: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new LinkError(`Invalid link (${field}).`);
  return v;
}

export function id(v: unknown, field: string, re = ID): string {
  if (typeof v !== 'string' || !re.test(v)) throw new LinkError(`Invalid link (${field}).`);
  return v;
}

export function lang(v: unknown): Lang {
  if (!isLang(v) || v === 'en') throw new LinkError('Invalid link (language).');
  return v;
}

export function obj(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new LinkError('Invalid link.');
  return v as Record<string, unknown>;
}

export function validateQuestionPayload(raw: unknown): QuestionPayload {
  const o = obj(raw);
  if (o.v !== 1) throw new LinkError('This link was made by a newer version of BriefReady.');
  if (!Array.isArray(o.q) || o.q.length < 1 || o.q.length > 10) throw new LinkError('Invalid link (questions).');
  return {
    v: 1,
    b: id(o.b, 'brief'),
    r: int(o.r, 1, 10, 'round'),
    n: id(o.n, 'nonce', NONCE),
    e: int(o.e, 0, 8.64e15, 'expiry'),
    t: str(o.t, 140, 'title'),
    g: str(o.g, 500, 'greeting', true),
    f: o.f === undefined ? undefined : str(o.f, 80, 'from', true),
    q: o.q.map((x) => {
      const q = obj(x);
      if (!Array.isArray(q.o) || q.o.length > 6) throw new LinkError('Invalid link (options).');
      if (q.ol !== undefined && (!Array.isArray(q.ol) || q.ol.length !== q.o.length)) throw new LinkError('Invalid link (translated options).');
      return {
        i: id(q.i, 'question id'),
        t: str(q.t, 300, 'question'),
        o: q.o.map((opt) => str(opt, 120, 'option')),
        ...(q.m === 1 ? { m: 1 as const } : {}),
        ...(q.tl !== undefined ? { tl: str(q.tl, 600, 'question') } : {}),
        ...(Array.isArray(q.ol) ? { ol: q.ol.map((opt) => str(opt, 240, 'option')) } : {}),
      };
    }),
    ...(o.l !== undefined ? { l: lang(o.l) } : {}),
    ...(o.tt !== undefined ? { tt: str(o.tt, 300, 'title') } : {}),
    ...(o.gl !== undefined ? { gl: str(o.gl, 1000, 'greeting', true) } : {}),
    ...(o.x !== undefined ? { x: relayRef(o.x) } : {}),
  };
}

export function validateReplyPayload(raw: unknown): ReplyPayload {
  const o = obj(raw);
  if (o.v !== 1) throw new LinkError('This reply was made by a newer version of BriefReady.');
  if (!Array.isArray(o.a) || o.a.length > 10) throw new LinkError('Invalid reply (answers).');
  return {
    v: 1,
    b: id(o.b, 'brief'),
    r: int(o.r, 1, 10, 'round'),
    n: id(o.n, 'nonce', NONCE),
    at: int(o.at, 0, 8.64e15, 'time'),
    a: o.a.map((x) => {
      const a = obj(x);
      return { i: id(a.i, 'question id'), v: str(a.v, 500, 'answer') };
    }),
  };
}

export function isExpired(p: { e: number }, now = Date.now()): boolean {
  return now > p.e;
}

export function newNonce(): string {
  const b = new Uint8Array(16);
  globalThis.crypto.getRandomValues(b);
  return toB64url(b);
}

/** Build a full link for this origin. */
export function linkFor(kind: 'a' | 'r' | 's' | 'k' | 'i', encoded: string, base: string): string {
  return `${base.replace(/#.*$/, '')}#/${kind}/${encoded}`;
}

/** Pull the payload out of a pasted link or raw code. */
export function extractPayload(input: string, kind: 'a' | 'r' | 's' | 'k' | 'i'): string | null {
  const t = input.trim();
  const m = t.match(new RegExp(`#/${kind}/([A-Za-z0-9._%-]+)`));
  if (m) return m[1];
  if (/^[zj]\.[A-Za-z0-9_-]+$/.test(t)) return t;
  return null;
}
