import type { Span } from './types';

/** Maximum message length the engine accepts. Longer input is cut, not rejected. */
export const MAX_INPUT_CHARS = 8000;

const CHAR_FOLD: Record<string, string> = {
  '‘': "'",
  '’': "'",
  '‚': "'",
  '‛': "'",
  '“': '"',
  '”': '"',
  '„': '"',
  '–': '-',
  '—': '-',
  '−': '-',
  ' ': ' ',
};

/** Normalise a message before analysis: unify line endings, drop control
 *  characters (keeps \n and \t), cap the length. Offsets refer to this string. */
export function cleanInput(raw: string): string {
  let s = raw.replace(/\r\n?/g, '\n');
  // eslint-disable-next-line no-control-regex
  s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, '');
  if (s.length > MAX_INPUT_CHARS) s = s.slice(0, MAX_INPUT_CHARS);
  return s;
}

/** Fold a string for matching and keep a map from folded index to source index. */
export function foldWithMap(s: string): { folded: string; map: number[] } {
  let folded = '';
  const map: number[] = [];
  let lastWasSpace = false;
  for (let i = 0; i < s.length; i++) {
    let ch = s[i];
    ch = CHAR_FOLD[ch] ?? ch;
    if (/\s/.test(ch)) {
      if (lastWasSpace) continue;
      ch = ' ';
      lastWasSpace = true;
    } else {
      lastWasSpace = false;
    }
    const lower = ch.toLowerCase();
    // toLowerCase can change length for a few characters; keep one-to-one.
    folded += lower.length === 1 ? lower : ch;
    map.push(i);
  }
  return { folded, map };
}

export function fold(s: string): string {
  return foldWithMap(s).folded.trim();
}

/** Find `quote` inside `source`, ignoring case, curly quotes and runs of
 *  whitespace. Returns the span in `source`, or null when it is not there. */
export function findQuote(source: string, quote: string): Span | null {
  const q = fold(quote).replace(/^["'\s]+|["'\s.,!?]+$/g, '');
  if (q.length < 2) return null;
  const { folded, map } = foldWithMap(source);
  const idx = folded.indexOf(q);
  if (idx < 0) return null;
  const start = map[idx];
  const end = map[idx + q.length - 1] + 1;
  return { start, end };
}

export interface Segment {
  text: string;
  span: Span;
}

/** Split into sentences, keeping offsets. Newlines also end a sentence. */
export function sentences(text: string): Segment[] {
  const out: Segment[] = [];
  // A full stop inside a token ("smilecare.in", "2.5k") does not end a sentence.
  // "।" is the full stop of Hindi, Marathi and Bengali.
  const re = /(?:[^.!?\n।]|[.!?](?=[^\s.!?]))+(?:[.!?।]+|\n|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    pushTrimmed(out, text, m.index, m.index + m[0].length);
  }
  return out;
}

/** Split a sentence into clauses at commas, semicolons and joining words. */
export function clauses(text: string, base: Segment): Segment[] {
  const out: Segment[] = [];
  const s = base.text;
  const re = /[,;:]|\s(?:and also|but|also|plus|aur|lekin|and)\s/gi;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    pushTrimmed(out, text, base.span.start + last, base.span.start + m.index);
    last = m.index + m[0].length;
  }
  pushTrimmed(out, text, base.span.start + last, base.span.end);
  return out;
}

function pushTrimmed(out: Segment[], text: string, start: number, end: number) {
  while (start < end && /[\s"'(\-*•]/.test(text[start])) start++;
  while (end > start && /[\s.!?,;:)"']/.test(text[end - 1])) end--;
  if (end - start >= 2) out.push({ text: text.slice(start, end), span: { start, end } });
}

export function overlaps(a: Span, b: Span): boolean {
  return a.start < b.end && b.start < a.end;
}

export function within(inner: Span, outer: Span): boolean {
  return inner.start >= outer.start && inner.end <= outer.end;
}

export function capitalise(s: string): string {
  const t = s.trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Run a global regex over text and return every match with its span. */
export function matchAll(text: string, re: RegExp): { match: RegExpExecArray; span: Span }[] {
  const flags = re.flags.includes('g') ? re.flags : re.flags + 'g';
  const g = new RegExp(re.source, flags);
  const out: { match: RegExpExecArray; span: Span }[] = [];
  let m: RegExpExecArray | null;
  while ((m = g.exec(text))) {
    if (m[0].length === 0) {
      g.lastIndex++;
      continue;
    }
    out.push({ match: m, span: { start: m.index, end: m.index + m[0].length } });
  }
  return out;
}

let counter = 0;
/** Short unique id. Uses crypto when available. */
export function uid(prefix: string): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.getRandomValues === 'function') {
    const b = new Uint8Array(6);
    c.getRandomValues(b);
    return prefix + '_' + Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 9);
  }
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter}`;
}

/**
 * The calendar date where the app runs (YYYY-MM-DD), not the UTC date: a document made at 02:00 IST
 * on 9 Dec must say 9 Dec, not 8 Dec.
 */
export function localDay(at: string | Date): string {
  const d = typeof at === 'string' ? new Date(at) : at;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
