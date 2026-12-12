// Voice notes and screenshots as input (docs/MEDIA.md, ADR-0014). A transcript or the text read from a
// screenshot is added to the client message under a header ("[Voice note 1]"), and every word keeps
// where it came from: a time in the recording or a box on the image. Quote Lock is unchanged — a fact
// still needs an exact span of the message — and that span now also leads back to the moment in the
// voice note or the place on the screenshot, so the receipt can be heard or seen.
import type { Brief, Span } from './types';

export interface SourceWord {
  /** Character offsets within the source's own text. */
  start: number;
  end: number;
  /** Seconds in the recording (voice notes). */
  t0?: number;
  t1?: number;
  /** Pixels on the image (screenshots). */
  box?: { x: number; y: number; w: number; h: number };
}

export interface InputSource {
  id: string;
  kind: 'audio' | 'image';
  /** "Voice note 1", "Screenshot 1". */
  name: string;
  /** The transcript or the text read from the image, exactly as it appears in the message. */
  text: string;
  words: SourceWord[];
  /** Where `text` starts in the brief's original message (set by composeMessage). */
  offset?: number;
  duration?: number;
  width?: number;
  height?: number;
  /** How the text was made, for the record: provider/model or "OCR (eng+hin)". */
  via?: string;
  /** Phone numbers, emails and UPI IDs (and faces) covered on the stored image. */
  redacted?: number;
}

export type SourceReceipt =
  | { kind: 'text' }
  | { kind: 'audio'; source: InputSource; t0: number; t1: number }
  | { kind: 'image'; source: InputSource; boxes: NonNullable<SourceWord['box']>[] };

/** One word as the engine will read it: control characters removed (as cleanInput does), spaces collapsed. */
// eslint-disable-next-line no-control-regex
const clean = (w: string) => w.replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();

/** The header line placed before a source's text in the message. */
export const sourceHeader = (s: Pick<InputSource, 'name'>) => `[${s.name}]`;

/**
 * Build a voice note's text from timed words. Joining the words ourselves keeps every character
 * offset exact, so a quote always maps back to the right second.
 */
export function fromTimedWords(words: { w: string; t0: number; t1: number }[]): { text: string; words: SourceWord[] } {
  let text = '';
  const out: SourceWord[] = [];
  for (const x of words) {
    const w = clean(x.w);
    if (!w) continue;
    if (text) text += ' ';
    out.push({ start: text.length, end: text.length + w.length, t0: x.t0, t1: x.t1 });
    text += w;
  }
  return { text, words: out };
}

/** The same for screenshot words with boxes, one line of the image per line of text. */
export function fromBoxedLines(lines: { w: string; box: NonNullable<SourceWord['box']> }[][]): { text: string; words: SourceWord[] } {
  let text = '';
  const out: SourceWord[] = [];
  for (const line of lines) {
    const ws = line.filter((x) => clean(x.w));
    if (!ws.length) continue;
    if (text) text += '\n';
    ws.forEach((x, i) => {
      if (i) text += ' ';
      const w = clean(x.w);
      out.push({ start: text.length, end: text.length + w.length, box: x.box });
      text += w;
    });
  }
  return { text, words: out };
}

/** The same screenshot without the words under the covered areas, its offsets rebuilt. */
export function withoutCovered(s: InputSource, areas: NonNullable<SourceWord['box']>[]): InputSource {
  const hidden = (b: NonNullable<SourceWord['box']>) =>
    areas.some((a) => {
      const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      return w > 0 && h > 0 && w * h > b.w * b.h * 0.3;
    });
  const lines: { w: string; box: NonNullable<SourceWord['box']> }[][] = [[]];
  s.words.forEach((x, i) => {
    if (i && s.text.slice(s.words[i - 1].end, x.start).includes('\n')) lines.push([]);
    if (x.box && !hidden(x.box)) lines[lines.length - 1].push({ w: s.text.slice(x.start, x.end), box: x.box });
  });
  return { ...s, ...fromBoxedLines(lines) };
}

/** The message the engine reads: what the freelancer pasted, then each source under its header. */
export function composeMessage(typed: string, sources: InputSource[]): { text: string; sources: InputSource[] } {
  let text = typed.trim();
  const placed: InputSource[] = [];
  for (const s of sources) {
    if (!s.text.trim()) continue;
    text += `${text ? '\n\n' : ''}${sourceHeader(s)}\n`;
    placed.push({ ...s, offset: text.length });
    text += s.text;
  }
  return { text, sources: placed };
}

/** Where a span of the message came from: plain text, a moment in a voice note, or boxes on a screenshot. */
export function receiptOf(brief: Pick<Brief, 'sources'>, span: Span): SourceReceipt {
  for (const s of brief.sources ?? []) {
    if (s.offset === undefined) continue;
    const a = span.start - s.offset;
    const b = span.end - s.offset;
    if (b <= 0 || a >= s.text.length) continue;
    const hit = s.words.filter((w) => w.end > a && w.start < b);
    if (!hit.length) continue;
    if (s.kind === 'audio') {
      const t0 = Math.min(...hit.map((w) => w.t0 ?? 0));
      const t1 = Math.max(...hit.map((w) => w.t1 ?? w.t0 ?? 0));
      return { kind: 'audio', source: s, t0, t1 };
    }
    return { kind: 'image', source: s, boxes: hit.map((w) => w.box!).filter(Boolean) };
  }
  return { kind: 'text' };
}

/** "0:42", "1:05:09". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** The receipt in words: "0:42 in Voice note 1", "Screenshot 1", or "client message". */
export function receiptLabel(r: SourceReceipt): string {
  if (r.kind === 'audio') return `${clock(r.t0)} in ${r.source.name.toLowerCase()}`;
  if (r.kind === 'image') return r.source.name.toLowerCase();
  return 'client message';
}
