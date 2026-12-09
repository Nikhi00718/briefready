// Gmail sign-in and passkeys in the browser (docs/SENDING.md, ADR-0015).
// Sign-in: OAuth code flow with PKCE and the gmail.send scope only. Google redirects back to this site's
// root with a one-time code; /api/gmail swaps it for a one-hour token, kept in this tab's session only.
// Passkey: created once per device; every email is approved by the passkey over its exact text.
import { fromB64url, toB64url } from '../engine';
import { emailChallenge, type Approval, type Email, type PasskeyRecord } from '../engine/mail';
import { randomSecret } from '../engine/relay';

const TOKEN = 'briefready.gmail';
const PKCE = 'briefready.gmail.pkce';
const PASSKEY = 'briefready.v1.passkey';

export { gmailConfig, passkeysSupported } from './gmailConfig';
import { gmailConfig } from './gmailConfig';

export function gmailToken(): string | null {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOKEN) ?? 'null');
    return t && typeof t.token === 'string' && t.exp > Date.now() + 60_000 ? t.token : null;
  } catch {
    return null;
  }
}

export function forgetGmail() {
  sessionStorage.removeItem(TOKEN);
}

/** Go to Google to allow sending. Comes back to the page the freelancer was on. */
export async function connectGmail(): Promise<void> {
  const cfg = await gmailConfig();
  if (!cfg.enabled || !cfg.clientId) throw new Error('Gmail sending is not switched on for this site.');
  const verifier = randomSecret(48);
  const challenge = toB64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const state = randomSecret(16);
  sessionStorage.setItem(PKCE, JSON.stringify({ verifier, state, back: location.hash || '#/' }));
  const q = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: `${location.origin}/`,
    response_type: 'code',
    scope: cfg.scope ?? 'https://www.googleapis.com/auth/gmail.send',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
    access_type: 'online',
    prompt: 'select_account',
  });
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
}

/** On start: finish a Gmail sign-in if Google just sent the freelancer back here. */
export async function finishGmail(): Promise<string | null> {
  const params = new URLSearchParams(location.search);
  if (!params.has('state') || (!params.has('code') && !params.has('error'))) return null;
  const saved = JSON.parse(sessionStorage.getItem(PKCE) ?? 'null') as { verifier: string; state: string; back: string } | null;
  sessionStorage.removeItem(PKCE);
  // Take the code out of the address bar at once.
  history.replaceState(null, '', `/${saved?.back ?? '#/'}`);
  if (!saved || params.get('state') !== saved.state) return 'The Gmail sign-in did not match this tab. Try connecting again.';
  if (params.has('error')) return 'Gmail was not connected.';
  const res = await fetch('/api/gmail', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: params.get('code'), verifier: saved.verifier, redirectUri: `${location.origin}/` }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || typeof body.accessToken !== 'string') return body.error ?? 'Gmail was not connected.';
  sessionStorage.setItem(TOKEN, JSON.stringify({ token: body.accessToken, exp: Date.now() + Number(body.expiresIn) * 1000 }));
  return 'Gmail connected for the next hour.';
}

// ── passkeys ───────────────────────────────────────────────────────────────

export function loadPasskey(): PasskeyRecord | null {
  try {
    const r = JSON.parse(localStorage.getItem(PASSKEY) ?? 'null');
    return r && typeof r.id === 'string' && (r.alg === -7 || r.alg === -257) && typeof r.spki === 'string' && r.rpId === location.hostname ? r : null;
  } catch {
    return null;
  }
}

/** Create this device's passkey for approving emails (fingerprint, face or PIN). */
export async function createPasskey(name: string): Promise<PasskeyRecord> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      rp: { name: 'BriefReady', id: location.hostname },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: name || 'freelancer', displayName: name || 'BriefReady freelancer' },
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { userVerification: 'required', residentKey: 'discouraged' },
      attestation: 'none',
      timeout: 120_000,
    },
  })) as PublicKeyCredential | null;
  const res = cred?.response as AuthenticatorAttestationResponse | undefined;
  const spki = res?.getPublicKey?.();
  const alg = res?.getPublicKeyAlgorithm?.();
  if (!cred || !spki || (alg !== -7 && alg !== -257)) throw new Error('This device could not create a passkey BriefReady can check.');
  const rec: PasskeyRecord = { id: toB64url(new Uint8Array(cred.rawId)), alg, spki: toB64url(new Uint8Array(spki)), rpId: location.hostname, createdAt: new Date().toISOString() };
  localStorage.setItem(PASSKEY, JSON.stringify(rec));
  return rec;
}

/** Ask the passkey to approve this exact email. */
export async function approveEmail(e: Email, key: PasskeyRecord): Promise<Approval> {
  const cred = (await navigator.credentials.get({
    publicKey: {
      challenge: (await emailChallenge(e)) as BufferSource,
      rpId: key.rpId,
      allowCredentials: [{ type: 'public-key', id: fromB64url(key.id) as BufferSource }],
      userVerification: 'required',
      timeout: 120_000,
    },
  })) as PublicKeyCredential | null;
  const r = cred?.response as AuthenticatorAssertionResponse | undefined;
  if (!cred || !r) throw new Error('The email was not approved.');
  return {
    credId: toB64url(new Uint8Array(cred.rawId)),
    authenticatorData: toB64url(new Uint8Array(r.authenticatorData)),
    clientDataJSON: toB64url(new Uint8Array(r.clientDataJSON)),
    signature: toB64url(new Uint8Array(r.signature)),
  };
}
