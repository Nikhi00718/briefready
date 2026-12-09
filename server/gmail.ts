// Gmail sign-in for sending (docs/SENDING.md, ADR-0015). The browser does the OAuth code flow with PKCE
// and the gmail.send scope only; this handler exchanges the one-time code for a short-lived access token,
// using the client secret that must stay on the server, and hands the token back to the browser. It asks
// for no refresh token and stores nothing. The browser then sends each approved email to Gmail itself.
//
// Configuration (server env only):
//   BRIEFREADY_GOOGLE_CLIENT_ID      OAuth client (type "Web application"); public, returned by GET
//   BRIEFREADY_GOOGLE_CLIENT_SECRET  never sent to the browser, never logged
//
// Security (SECURITY.md T26): POST JSON only; redirect URI must be this site's root (same origin as the
// request); code and verifier format checks; the granted scopes must include gmail.send; rate limit;
// generic errors.

export interface GmailEnv {
  BRIEFREADY_GOOGLE_CLIENT_ID?: string;
  BRIEFREADY_GOOGLE_CLIENT_SECRET?: string;
}

export const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const hits = new Map<string, number[]>();

export function resetGmailLimits() {
  hits.clear();
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}

/** The redirect URI must be the root of the site the request came from. */
function allowedRedirect(redirect: string, request: Request): boolean {
  try {
    const r = new URL(redirect);
    const origin = request.headers.get('origin') ?? new URL(request.url).origin;
    const local = r.hostname === 'localhost' || r.hostname === '127.0.0.1';
    return r.origin === origin && r.pathname === '/' && !r.search && !r.hash && (r.protocol === 'https:' || local);
  } catch {
    return false;
  }
}

export async function handleGmail(request: Request, env: GmailEnv, ip: string, fetchImpl: typeof fetch = fetch): Promise<Response> {
  const enabled = Boolean(env.BRIEFREADY_GOOGLE_CLIENT_ID && env.BRIEFREADY_GOOGLE_CLIENT_SECRET);
  if (request.method === 'GET') return json(enabled ? { enabled, clientId: env.BRIEFREADY_GOOGLE_CLIENT_ID, scope: GMAIL_SCOPE } : { enabled });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  if (!enabled) return json({ error: 'Gmail sending is not switched on for this site.' }, 503);
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return json({ error: 'Send JSON.' }, 415);
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (recent.length > 10) return json({ error: 'Too many requests. Try again in a minute.' }, 429);

  let body: { code?: unknown; verifier?: unknown; redirectUri?: unknown };
  try {
    const text = await request.text();
    if (text.length > 4096) return json({ error: 'Too large.' }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ error: 'Send JSON.' }, 400);
  }
  const { code, verifier, redirectUri } = body;
  if (typeof code !== 'string' || !/^[A-Za-z0-9/._~-]{10,512}$/.test(code)) return json({ error: 'Invalid code.' }, 400);
  if (typeof verifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return json({ error: 'Invalid verifier.' }, 400);
  if (typeof redirectUri !== 'string' || !allowedRedirect(redirectUri, request)) return json({ error: 'Invalid redirect.' }, 400);

  try {
    const res = await fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.BRIEFREADY_GOOGLE_CLIENT_ID!,
        client_secret: env.BRIEFREADY_GOOGLE_CLIENT_SECRET!,
        code,
        code_verifier: verifier,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      }),
    });
    if (!res.ok) return json({ error: 'Google did not accept the sign-in. Try connecting again.' }, 502);
    const t = (await res.json()) as { access_token?: unknown; expires_in?: unknown; scope?: unknown };
    const scopes = typeof t.scope === 'string' ? t.scope.split(' ') : [];
    if (typeof t.access_token !== 'string' || !scopes.includes(GMAIL_SCOPE)) return json({ error: 'Gmail sending was not allowed in the Google prompt.' }, 403);
    const expiresIn = Math.min(3600, Math.max(60, Number(t.expires_in) || 3600));
    // Only the short-lived access token goes back; a refresh token, if Google sent one, is dropped.
    return json({ accessToken: t.access_token, expiresIn });
  } catch {
    return json({ error: 'Google did not answer in time.' }, 504);
  }
}
