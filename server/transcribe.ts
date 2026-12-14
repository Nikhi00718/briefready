// Voice-note transcription (docs/MEDIA.md, ADR-0014). Web-standard Request → Response handler used by
// the Vercel function and the dev server. Runs only when the freelancer adds a voice note; the audio
// goes to the speech provider and nowhere else, and nothing is stored.
//
// Enabled only when BRIEFREADY_STT_KEY is set. Configuration (server env only):
//   BRIEFREADY_STT_KEY       provider key — never sent to the browser, never logged
//   BRIEFREADY_STT_BASE_URL  OpenAI-compatible API. Default from the key: a Groq key (gsk_…) uses
//                            https://api.groq.com/openai/v1, any other key https://api.openai.com/v1
//   BRIEFREADY_STT_MODEL     default from the key: whisper-large-v3-turbo (Groq) or whisper-1 (OpenAI);
//                            word timings need a Whisper model
//
// Security (SECURITY.md T22): POST only, audio content types only, 4 MB cap (Vercel's request limit is
// 4.5 MB), per-IP rate limit, 60 s timeout, generic errors, the provider's answer is validated and capped.

import { crossSite, CROSS_SITE_ERROR, firstOver, LIMITS, type GuardEnv } from './guard.js';
export interface SttEnv extends GuardEnv {
  BRIEFREADY_STT_KEY?: string;
  BRIEFREADY_STT_BASE_URL?: string;
  BRIEFREADY_STT_MODEL?: string;
}

export interface TimedWord {
  w: string;
  t0: number;
  t1: number;
}

export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const MAX_WORDS = 4000;
const RATE_LIMIT = 6;
const RATE_WINDOW = 60_000;
const TIMEOUT_MS = 60_000;
const AUDIO_TYPES = /^audio\/(?:ogg|opus|mpeg|mp3|mp4|m4a|x-m4a|aac|wav|x-wav|webm|amr|3gpp)(?:;|$)/i;
/**
 * Whisper follows the style of its prompt, not instructions: these lines show English mixed with Indian
 * languages in Latin letters, the way it is typed in chats, and the words that matter in this work.
 */
const PROMPT = 'Hi, I need a website for my shop, budget around 30k. Mujhe app chahiye, jaldi. Enakku oru website venum, blog vendam. Naaku logo kavali. Namage website beku, login beda. Mala app pahije. Online ordering, booking, UPI.';
const hits = new Map<string, number[]>();

/** Provider from the settings; without them, from the key (Groq keys start with gsk_, and Groq has a free tier). */
export function sttProvider(env: SttEnv): { base: string; model: string } {
  const groq = (env.BRIEFREADY_STT_KEY ?? '').startsWith('gsk_');
  return {
    base: (env.BRIEFREADY_STT_BASE_URL || (groq ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1')).replace(/\/+$/, ''),
    model: env.BRIEFREADY_STT_MODEL || (groq ? 'whisper-large-v3-turbo' : 'whisper-1'),
  };
}

export function sttRateLimited(ip: string, now = Date.now()): boolean {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW);
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return false;
}

export function resetSttRateLimit() {
  hits.clear();
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}

/** The provider's verbose_json → timed words, validated. */
export function parseTranscript(raw: unknown): { words: TimedWord[]; duration?: number; language?: string } {
  if (!raw || typeof raw !== 'object') return { words: [] };
  const o = raw as Record<string, unknown>;
  const list = Array.isArray(o.words) ? o.words : [];
  const words: TimedWord[] = [];
  for (const x of list.slice(0, MAX_WORDS)) {
    if (!x || typeof x !== 'object') continue;
    const r = x as Record<string, unknown>;
    const w = typeof r.word === 'string' ? r.word.slice(0, 60) : '';
    const t0 = Number(r.start);
    const t1 = Number(r.end);
    if (!w.trim() || !Number.isFinite(t0) || !Number.isFinite(t1) || t0 < 0 || t1 < t0 || t1 > 36_000) continue;
    words.push({ w, t0: Math.round(t0 * 100) / 100, t1: Math.round(t1 * 100) / 100 });
  }
  const duration = Number(o.duration);
  return { words, ...(Number.isFinite(duration) && duration > 0 ? { duration } : {}), ...(typeof o.language === 'string' ? { language: o.language.slice(0, 20) } : {}) };
}

export async function handleTranscribe(request: Request, env: SttEnv, ip: string, fetchImpl: typeof fetch = fetch): Promise<Response> {
  const enabled = Boolean(env.BRIEFREADY_STT_KEY);
  if (request.method === 'GET') return json({ enabled });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  if (!enabled) return json({ error: 'Voice notes are not switched on for this site.' }, 503);
  const type = request.headers.get('content-type') ?? '';
  if (!AUDIO_TYPES.test(type)) return json({ error: 'Send an audio file (ogg/opus, m4a, mp3, wav or webm).' }, 415);
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > MAX_AUDIO_BYTES) return json({ error: 'That voice note is too large (4 MB at most).' }, 413);
  if (crossSite(request)) return json({ error: CROSS_SITE_ERROR }, 403);
  if (sttRateLimited(ip)) return json({ error: 'Too many voice notes at once. Try again in a minute.' }, 429);
  if (await firstOver(LIMITS.transcribe, ip, env)) return json({ error: 'Voice notes are busy right now. Try again later, or type the message.' }, 429);

  const audio = await request.arrayBuffer();
  if (audio.byteLength === 0) return json({ error: 'The file is empty.' }, 400);
  if (audio.byteLength > MAX_AUDIO_BYTES) return json({ error: 'That voice note is too large (4 MB at most).' }, 413);

  const { base, model } = sttProvider(env);
  // Providers check the file name's extension: WhatsApp's .opus is Ogg, and audio/mpeg is .mp3.
  const sub = (type.match(/^audio\/(?:x-)?([a-z0-9]+)/i)?.[1] ?? 'ogg').toLowerCase();
  const ext = ({ opus: 'ogg', mpeg: 'mp3' } as Record<string, string>)[sub] ?? sub;
  const form = new FormData();
  form.append('file', new Blob([audio], { type: type.split(';')[0] }), `voice-note.${ext}`);
  form.append('model', model);
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'word');
  form.append('prompt', PROMPT);
  form.append('temperature', '0');

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(`${base}/audio/transcriptions`, { method: 'POST', headers: { authorization: `Bearer ${env.BRIEFREADY_STT_KEY}` }, body: form, signal: ctl.signal });
    if (!res.ok) return json({ error: 'The transcription service could not read this voice note.' }, 502);
    const parsed = parseTranscript(await res.json());
    if (!parsed.words.length) return json({ error: 'No words were heard in this voice note.' }, 422);
    return json({ ...parsed, via: `${new URL(base).hostname} · ${model}` });
  } catch {
    return json({ error: 'The transcription service did not answer in time.' }, 504);
  } finally {
    clearTimeout(timer);
  }
}
