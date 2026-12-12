import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { OCR_FILES } from '../server/ocrAssets';
// Voice notes and screenshots as input (docs/MEDIA.md): receipts that lead back to a moment in the
// recording or a box on the image, and the transcription endpoint's guards.
import { beforeEach, describe, expect, it } from 'vitest';
import { analyze, composeMessage, fromBoxedLines, fromTimedWords, receiptLabel, receiptOf, withoutCovered, type InputSource } from '../src/engine';
import { handleTranscribe, parseTranscript, resetSttRateLimit } from '../server/transcribe';

function voice(words: string, start = 0, step = 0.5): InputSource {
  const timed = words.split(' ').map((w, i) => ({ w, t0: start + i * step, t1: start + i * step + step * 0.9 }));
  const { text, words: ws } = fromTimedWords(timed);
  return { id: 'vn1', kind: 'audio', name: 'Voice note 1', text, words: ws, duration: start + timed.length * step };
}

describe('source receipts', () => {
  it('timed words keep exact offsets, and a quote maps back to its seconds', () => {
    const v = voice('Hi I need a website for my bakery with online ordering budget around 25k', 30);
    expect(v.text).toBe('Hi I need a website for my bakery with online ordering budget around 25k');
    const { text, sources } = composeMessage('From WhatsApp:', [v]);
    expect(text).toBe('From WhatsApp:\n\n[Voice note 1]\nHi I need a website for my bakery with online ordering budget around 25k');
    const at = text.indexOf('online ordering');
    const r = receiptOf({ sources }, { start: at, end: at + 'online ordering'.length });
    expect(r).toMatchObject({ kind: 'audio', t0: 34.5, t1: 35.45 });
    expect(receiptLabel(r)).toBe('0:34 in voice note 1');
    expect(receiptOf({ sources }, { start: 0, end: 4 })).toEqual({ kind: 'text' });
  });

  it('screenshot words keep their boxes, one image line per text line', () => {
    const { text, words } = fromBoxedLines([
      [{ w: 'Need', box: { x: 10, y: 10, w: 40, h: 12 } }, { w: 'logo', box: { x: 55, y: 10, w: 30, h: 12 } }],
      [{ w: 'by', box: { x: 10, y: 30, w: 15, h: 12 } }, { w: 'Friday', box: { x: 30, y: 30, w: 45, h: 12 } }],
    ]);
    expect(text).toBe('Need logo\nby Friday');
    const s: InputSource = { id: 'ss1', kind: 'image', name: 'Screenshot 1', text, words };
    const { text: msg, sources } = composeMessage('', [s]);
    const at = msg.indexOf('by Friday');
    const r = receiptOf({ sources }, { start: at, end: at + 9 });
    expect(r).toMatchObject({ kind: 'image', boxes: [{ x: 10, y: 30, w: 15, h: 12 }, { x: 30, y: 30, w: 45, h: 12 }] });
    expect(receiptLabel(r)).toBe('screenshot 1');
  });

  it('covering part of a screenshot removes the words under it and keeps every other receipt exact', () => {
    const line = (y: number, ...ws: string[]) => ws.map((w, i) => ({ w, box: { x: 10 + i * 100, y, w: 90, h: 20 } }));
    const s: InputSource = { id: 'ss1', kind: 'image', name: 'Screenshot 1', width: 500, height: 200, ...fromBoxedLines([line(10, 'Meera', 'online'), line(60, 'Need', 'a', 'website'), line(110, 'budget', '30k')]) };
    const c = withoutCovered(s, [{ x: 0, y: 0, w: 500, h: 40 }]);
    expect(c.text).toBe('Need a website\nbudget 30k');
    const { text, sources } = composeMessage('', [c]);
    const at = text.indexOf('30k');
    expect(receiptOf({ sources }, { start: at, end: at + 3 })).toMatchObject({ kind: 'image', boxes: [{ x: 110, y: 110 }] });
    // A finger that barely touches a word does not remove it.
    expect(withoutCovered(s, [{ x: 0, y: 0, w: 500, h: 12 }]).text).toBe(s.text);
  });

  it('a full review of a voice note: every confirmed item is an exact span and leads back to a time', () => {
    const v = voice('Hello I need a website for my bakery with online ordering and photo gallery need it in 2 weeks budget 30000 fixed', 0, 0.4);
    const b = analyze({ text: '', sources: [v] });
    expect(b.sources).toHaveLength(1);
    expect(b.original.startsWith('[Voice note 1]\n')).toBe(true);
    const confirmed = b.items.filter((i) => i.status === 'confirmed' && i.quote);
    expect(confirmed.length).toBeGreaterThan(2);
    for (const i of confirmed) {
      expect(b.original.slice(i.quote!.span.start, i.quote!.span.end)).toBe(i.quote!.text);
      const r = receiptOf(b, i.quote!.span);
      expect(r.kind, i.label).toBe('audio');
    }
  });

  it('control characters in heard or read words cannot shift the offsets', () => {
    const { text, words } = fromTimedWords([
      { w: 'two​', t0: 0, t1: 0.3 },
      { w: '\u0007pages', t0: 0.3, t1: 0.6 },
    ]);
    expect(text).toBe('two pages');
    const b = analyze({ text: 'Website:', sources: [{ id: 'v', kind: 'audio', name: 'Voice note 1', text, words }] });
    const s = b.sources![0];
    expect(b.original.slice(s.offset!, s.offset! + s.text.length)).toBe('two pages');
  });

  it('changing the project type keeps the sources and their offsets', async () => {
    const { changeProjectType } = await import('../src/engine');
    const b = analyze({ text: 'Need help', sources: [voice('I want an app for my gym members to book classes')] });
    const next = changeProjectType(b, 'app');
    expect(next.sources).toEqual(b.sources);
  });
});

describe('transcription endpoint', () => {
  const env = { BRIEFREADY_STT_KEY: 'test-key-not-real' };
  const ok = async () => new Response(JSON.stringify({ text: 'hi', duration: 3.2, language: 'hindi', words: [{ word: 'Mujhe', start: 0, end: 0.4 }, { word: 'website', start: 0.4, end: 0.9 }, { word: 'chahiye', start: 0.9, end: 1.4 }] }));
  const audio = (bytes = 1000, type = 'audio/ogg') => new Request('http://x/api/transcribe', { method: 'POST', headers: { 'content-type': type }, body: new Uint8Array(bytes) });
  beforeEach(() => resetSttRateLimit());

  it('says whether it is switched on, without revealing anything else', async () => {
    expect(await (await handleTranscribe(new Request('http://x', { method: 'GET' }), {}, '1')).json()).toEqual({ enabled: false });
    expect(await (await handleTranscribe(new Request('http://x', { method: 'GET' }), env, '1')).json()).toEqual({ enabled: true });
  });

  it('refuses when off, wrong types, empty and oversized files', async () => {
    expect((await handleTranscribe(audio(), {}, '1')).status).toBe(503);
    expect((await handleTranscribe(audio(1000, 'text/plain'), env, '1')).status).toBe(415);
    expect((await handleTranscribe(audio(0), env, '1', ok)).status).toBe(400);
    expect((await handleTranscribe(audio(4 * 1024 * 1024 + 1), env, '1', ok)).status).toBe(413);
    expect((await handleTranscribe(new Request('http://x', { method: 'PUT' }), env, '1')).status).toBe(405);
  });

  it('returns timed words, sends the right request, and never echoes the key', async () => {
    let sent: { url: string; auth: string | null; fields: string[] } | null = null;
    const spy = async (url: string | URL | Request, init?: RequestInit) => {
      const form = init!.body as FormData;
      sent = { url: String(url), auth: new Headers(init!.headers).get('authorization'), fields: [...form.keys()] };
      return ok();
    };
    const res = await handleTranscribe(audio(2000, 'audio/ogg; codecs=opus'), env, '1', spy as typeof fetch);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.words).toEqual([{ w: 'Mujhe', t0: 0, t1: 0.4 }, { w: 'website', t0: 0.4, t1: 0.9 }, { w: 'chahiye', t0: 0.9, t1: 1.4 }]);
    expect(body.via).toBe('api.openai.com · whisper-1');
    expect(JSON.stringify(body)).not.toContain('test-key-not-real');
    expect(sent!.url).toBe('https://api.openai.com/v1/audio/transcriptions');
    expect(sent!.auth).toBe('Bearer test-key-not-real');
    expect(sent!.fields).toEqual(expect.arrayContaining(['file', 'model', 'response_format', 'timestamp_granularities[]', 'prompt']));
  });

  it('names the file so the provider accepts it: WhatsApp .opus goes as .ogg, audio/mpeg as .mp3', async () => {
    const names: string[] = [];
    const spy = async (_u: string | URL | Request, init?: RequestInit) => {
      names.push(((init!.body as FormData).get('file') as File).name);
      return ok();
    };
    for (const t of ['audio/opus', 'audio/ogg; codecs=opus', 'audio/mpeg', 'audio/x-m4a', 'audio/webm']) await handleTranscribe(audio(100, t), env, `n-${t}`, spy as typeof fetch);
    expect(names).toEqual(['voice-note.ogg', 'voice-note.ogg', 'voice-note.mp3', 'voice-note.m4a', 'voice-note.webm']);
  });

  it('picks the provider from the key, unless the settings say otherwise', async () => {
    const { sttProvider } = await import('../server/transcribe');
    expect(sttProvider({ BRIEFREADY_STT_KEY: 'gsk_test' })).toEqual({ base: 'https://api.groq.com/openai/v1', model: 'whisper-large-v3-turbo' });
    expect(sttProvider({ BRIEFREADY_STT_KEY: 'sk-test' })).toEqual({ base: 'https://api.openai.com/v1', model: 'whisper-1' });
    expect(sttProvider({ BRIEFREADY_STT_KEY: 'gsk_test', BRIEFREADY_STT_BASE_URL: 'https://stt.example/v1/', BRIEFREADY_STT_MODEL: 'm' })).toEqual({ base: 'https://stt.example/v1', model: 'm' });
    let url = '';
    const spy = (async (u: string) => {
      url = u;
      return ok();
    }) as unknown as typeof fetch;
    await handleTranscribe(audio(100, 'audio/ogg'), { BRIEFREADY_STT_KEY: 'gsk_test' }, 'groq-ip', spy);
    expect(url).toBe('https://api.groq.com/openai/v1/audio/transcriptions');
  });

  it('rate-limits per address and hides provider errors', async () => {
    for (let i = 0; i < 6; i++) await handleTranscribe(audio(), env, '9', ok);
    expect((await handleTranscribe(audio(), env, '9', ok)).status).toBe(429);
    const bad = async () => new Response('secret upstream detail', { status: 500 });
    const res = await handleTranscribe(audio(), env, '10', bad);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('secret upstream detail');
  });

  it('drops malformed words from the provider', () => {
    expect(parseTranscript({ words: [{ word: 'ok', start: 1, end: 2 }, { word: '', start: 0, end: 1 }, { word: 'x', start: 5, end: 4 }, { word: 'y', start: 'a', end: 1 }, null] }).words).toEqual([{ w: 'ok', t0: 1, t1: 2 }]);
    expect(parseTranscript('nope').words).toEqual([]);
  });
});

describe('screenshot reading is self-hosted (T23)', () => {
  it('every OCR file the site serves under /ocr/ exists in node_modules', () => {
    for (const [served, file] of Object.entries(OCR_FILES)) {
      expect(served.startsWith('ocr/')).toBe(true);
      expect(existsSync(join('node_modules', file)), file).toBe(true);
    }
  });
  it('the reader points tesseract.js at those same-origin paths, with no blob worker', () => {
    const code = readFileSync('src/ui/media.ts', 'utf8');
    expect(code).toContain("workerPath: '/ocr/worker.min.js'");
    expect(code).toContain("corePath: '/ocr/core'");
    expect(code).toContain("langPath: '/ocr/lang'");
    expect(code).toContain('workerBlobURL: false');
    expect(code).not.toMatch(/https?:\/\/(cdn|unpkg|jsdelivr)/);
  });
});
