// Sending from the freelancer's Gmail with passkey approval (docs/SENDING.md, ADR-0015).
// An email is sent only with a passkey signature over its exact text: the challenge the passkey signs
// is the SHA-256 of the recipient, subject and body, so an edited email needs a new approval.
import { clone, trace } from './brief';
import { fromB64url, toB64url } from './links';
import type { Brief, SentEmail } from './types';

export interface Email {
  to: string;
  subject: string;
  body: string;
}

/** A passkey kept by this device: its id, algorithm and public key (SPKI). */
export interface PasskeyRecord {
  id: string;
  alg: -7 | -257;
  spki: string;
  rpId: string;
  createdAt: string;
}

/** A WebAuthn assertion (navigator.credentials.get) over one email. */
export interface Approval {
  credId: string;
  authenticatorData: string;
  clientDataJSON: string;
  signature: string;
}

export type ApprovalCheck = { ok: true; fingerprint: string } | { ok: false; reason: string };

const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
export const isEmail = (s: string) => s.length <= 254 && EMAIL.test(s);

const enc = new TextEncoder();
const sha = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource));

/** The bytes a passkey signs for this email (its challenge). */
export async function emailChallenge(e: Email): Promise<Uint8Array> {
  return sha(enc.encode(JSON.stringify(['briefready-email-v1', e.to.trim().toLowerCase(), e.subject, e.body])));
}

/** Short hex fingerprint of an email, kept as the record of what was approved and sent. */
export async function emailFingerprint(e: Email): Promise<string> {
  return [...(await emailChallenge(e))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** ECDSA signatures from authenticators are DER; WebCrypto wants r‖s (64 bytes). */
function derToRaw(der: Uint8Array): Uint8Array {
  if (der[0] !== 0x30) throw new Error('bad signature');
  let i = 2;
  if (der[1] & 0x80) i = 2 + (der[1] & 0x7f);
  const part = () => {
    if (der[i] !== 0x02) throw new Error('bad signature');
    const len = der[i + 1];
    let v = der.subarray(i + 2, i + 2 + len);
    i += 2 + len;
    while (v.length > 32 && v[0] === 0) v = v.subarray(1);
    if (v.length > 32) throw new Error('bad signature');
    const out = new Uint8Array(32);
    out.set(v, 32 - v.length);
    return out;
  };
  const r = part();
  const s = part();
  const raw = new Uint8Array(64);
  raw.set(r);
  raw.set(s, 32);
  return raw;
}

/**
 * Check a passkey approval against the exact email, this site and this device's passkey:
 * the challenge is the email's hash, the origin and relying party match, the user was present and
 * verified (PIN, fingerprint or face), and the signature verifies with the stored public key.
 */
export async function verifyApproval(e: Email, a: Approval, key: PasskeyRecord, origin: string): Promise<ApprovalCheck> {
  try {
    if (a.credId !== key.id) return { ok: false, reason: 'A different passkey signed this.' };
    const clientData = fromB64url(a.clientDataJSON);
    const cd = JSON.parse(new TextDecoder().decode(clientData));
    const challenge = await emailChallenge(e);
    if (cd.type !== 'webauthn.get') return { ok: false, reason: 'Not a passkey approval.' };
    if (cd.challenge !== toB64url(challenge)) return { ok: false, reason: 'The approval is for a different email text.' };
    if (cd.origin !== origin) return { ok: false, reason: 'The approval came from another site.' };
    const auth = fromB64url(a.authenticatorData);
    if (auth.length < 37) return { ok: false, reason: 'Damaged approval.' };
    const rpHash = await sha(enc.encode(key.rpId));
    if (!rpHash.every((b, i) => b === auth[i])) return { ok: false, reason: 'The approval is for another site.' };
    const flags = auth[32];
    if (!(flags & 0x01) || !(flags & 0x04)) return { ok: false, reason: 'The passkey did not verify you (PIN, fingerprint or face).' };
    const signed = new Uint8Array(auth.length + 32);
    signed.set(auth);
    signed.set(await sha(clientData), auth.length);
    const spki = fromB64url(key.spki) as BufferSource;
    const sig = fromB64url(a.signature);
    const good =
      key.alg === -7
        ? await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), derToRaw(sig) as BufferSource, signed as BufferSource)
        : await crypto.subtle.verify('RSASSA-PKCS1-v1_5', await crypto.subtle.importKey('spki', spki, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']), sig as BufferSource, signed as BufferSource);
    if (!good) return { ok: false, reason: 'The passkey signature does not match.' };
    return { ok: true, fingerprint: [...challenge].map((b) => b.toString(16).padStart(2, '0')).join('') };
  } catch {
    return { ok: false, reason: 'Damaged approval.' };
  }
}

const b64 = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/** RFC 5322 message, UTF-8, base64 body; header injection refused. Gmail fills in From. */
export function buildMime(e: Email): string {
  const to = e.to.trim();
  if (!isEmail(to)) throw new Error('Enter one valid email address.');
  const subject = e.subject.replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
  const body = b64(enc.encode(e.body.replace(/\r?\n/g, '\r\n'))).replace(/.{76}/g, '$&\r\n');
  return [`To: ${to}`, `Subject: =?UTF-8?B?${b64(enc.encode(subject))}?=`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', body].join('\r\n');
}

export const GMAIL_SEND = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

/**
 * Send one email through Gmail, only after the approval verifies for this exact email. There is no
 * other path to Gmail in the app: every send goes through this check.
 */
export async function sendApproved(e: Email, a: Approval, key: PasskeyRecord, origin: string, token: string, fetchImpl: typeof fetch = fetch): Promise<{ fingerprint: string; id?: string }> {
  const check = await verifyApproval(e, a, key, origin);
  if (!check.ok) throw new Error(check.reason);
  const raw = toB64url(enc.encode(buildMime(e)));
  const res = await fetchImpl(GMAIL_SEND, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ raw }) });
  if (res.status === 401) throw new Error('Gmail sign-in expired. Connect Gmail again.');
  if (!res.ok) throw new Error('Gmail did not send the email.');
  const body = (await res.json().catch(() => ({}))) as { id?: string };
  return { fingerprint: check.fingerprint, ...(typeof body.id === 'string' ? { id: body.id } : {}) };
}

/** Many mail apps cut a draft link beyond about 2,000 characters, which would break a long client link. */
export const MAX_MAILTO = 1900;

export interface MailDraft {
  fingerprint: string;
  href: string;
  /** The message is too long for a draft link: the caller copies it and the draft asks to paste it. */
  paste: boolean;
}

/** The approved email as a draft for the freelancer's own mail app; refused unless the approval verifies. */
export async function draftApproved(e: Email, a: Approval, key: PasskeyRecord, origin: string): Promise<MailDraft> {
  const to = e.to.trim();
  if (!isEmail(to)) throw new Error('Enter one valid email address.');
  const check = await verifyApproval(e, a, key, origin);
  if (!check.ok) throw new Error(check.reason);
  const base = `mailto:${encodeURIComponent(to).replace('%40', '@')}?subject=${encodeURIComponent(e.subject.replace(/[\r\n]+/g, ' ').trim())}`;
  const full = `${base}&body=${encodeURIComponent(e.body.replace(/\r?\n/g, '\r\n'))}`;
  return full.length <= MAX_MAILTO ? { fingerprint: check.fingerprint, href: full, paste: false } : { fingerprint: check.fingerprint, href: base, paste: true };
}

/** Record an approved email on the brief (and remember the client's address). */
export function recordEmail(input: Brief, sent: SentEmail): Brief {
  const brief = clone(input);
  brief.clientEmail = sent.to;
  brief.emails = [...(brief.emails ?? []), sent].slice(-50);
  const what =
    sent.via === 'mail-app'
      ? `Email to ${sent.to} (${sent.kind}) approved with your passkey and opened in your mail app; you press Send there`
      : `Emailed ${sent.to} from your Gmail (${sent.kind}), approved with your passkey`;
  trace(brief, 'send', `${what} · ${sent.fingerprint.slice(0, 12)}.`, 'info', new Date(sent.at));
  brief.updatedAt = sent.at;
  return brief;
}
