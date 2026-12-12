// Reading voice notes and screenshots on the freelancer's side (docs/MEDIA.md).
// Voice notes: sent to /api/transcribe only when the freelancer asks, for words with timings.
// Screenshots: read in this browser with tesseract.js (self-hosted under /ocr/); phone numbers, emails,
// UPI IDs and links found in the text — and faces, where the browser can detect them — are covered
// before the image is kept. Nothing about a screenshot leaves the device.
import { OCR_LANGS } from '../ocrLangs';
import { findPrivate, fromBoxedLines, fromTimedWords, type InputSource, type SourceWord } from '../engine';

export type Box = NonNullable<SourceWord['box']>;

/** Whether the site has voice notes switched on (a speech key is set on the server). */
export async function voiceEnabled(): Promise<boolean> {
  try {
    const r = await fetch('/api/transcribe', { method: 'GET' });
    return r.ok && Boolean((await r.json()).enabled);
  } catch {
    return false;
  }
}

/** Transcribe one voice note into a source with timed words. */
export async function transcribe(file: File, n: number): Promise<InputSource> {
  const res = await fetch('/api/transcribe', { method: 'POST', headers: { 'content-type': file.type || guessAudioType(file.name) }, body: file });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'The voice note could not be transcribed.');
  const { text, words } = fromTimedWords(body.words);
  return { id: `vn${n}`, kind: 'audio', name: `Voice note ${n}`, text, words, duration: body.duration, via: body.via };
}

function guessAudioType(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase();
  return ext === 'mp3' ? 'audio/mpeg' : ext === 'm4a' ? 'audio/mp4' : ext === 'wav' ? 'audio/wav' : ext === 'webm' ? 'audio/webm' : 'audio/ogg';
}

interface OcrWord {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

/** Read a screenshot: words with boxes (English + one Indian language), then a covered copy to keep. */
export async function readScreenshot(file: File, n: number, onProgress?: (p: number) => void, lang = 'hin'): Promise<{ source: InputSource; image: Blob }> {
  const bitmap = await createImageBitmap(file);
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker(['eng', lang], 1, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/core',
    langPath: '/ocr/lang',
    workerBlobURL: false,
    gzip: true,
    logger: (m: { status: string; progress: number }) => m.status === 'recognizing text' && onProgress?.(m.progress),
  });
  try {
    const { data } = await worker.recognize(file, {}, { blocks: true });
    const lines: { w: string; box: Box }[][] = [];
    for (const block of data.blocks ?? []) {
      for (const para of block.paragraphs) {
        for (const line of para.lines) {
          lines.push(
            (line.words as OcrWord[])
              .filter((w) => w.text.trim())
              .map((w) => ({ w: ocrFix(w.text), box: { x: w.bbox.x0, y: w.bbox.y0, w: w.bbox.x1 - w.bbox.x0, h: w.bbox.y1 - w.bbox.y0 } })),
          );
        }
      }
    }
    const { text, words } = fromBoxedLines(lines);
    const hide = await privateBoxes(text, words, bitmap);
    const image = await covered(bitmap, hide);
    return {
      source: { id: `ss${n}`, kind: 'image', name: `Screenshot ${n}`, text, words, width: bitmap.width, height: bitmap.height, via: `OCR in this browser (English + ${OCR_LANGS.find(([l]) => l === lang)?.[1] ?? lang})`, redacted: hide.length },
      image,
    };
  } finally {
    await worker.terminate();
  }
}

/** Tesseract often reads a lone capital I as a bar. */
const ocrFix = (w: string) => (w === '|' ? 'I' : w);

/** Boxes to cover: words that are phone numbers, emails, UPI IDs, links or ID numbers; and faces if the browser can find them. */
async function privateBoxes(text: string, words: SourceWord[], bitmap: ImageBitmap): Promise<Box[]> {
  const boxes = findPrivate(text).flatMap((p) => words.filter((w) => w.end > p.span.start && w.start < p.span.end && w.box).map((w) => w.box!));
  const FD = (globalThis as unknown as { FaceDetector?: new () => { detect(i: ImageBitmap): Promise<{ boundingBox: DOMRectReadOnly }[]> } }).FaceDetector;
  if (FD) {
    try {
      for (const f of await new FD().detect(bitmap)) boxes.push({ x: f.boundingBox.x, y: f.boundingBox.y, w: f.boundingBox.width, h: f.boundingBox.height });
    } catch {
      /* face detection unavailable on this device */
    }
  }
  return boxes;
}

/** Cover more areas of a stored image; `width` is the width the boxes are measured in. */
export async function coverImage(image: Blob, boxes: Box[], width: number): Promise<Blob> {
  const bitmap = await createImageBitmap(image);
  const k = bitmap.width / width;
  return covered(bitmap, boxes.map((b) => ({ x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k })));
}

/** A copy of the image with the boxes covered, scaled to at most 1400 px wide, as JPEG. */
async function covered(bitmap: ImageBitmap, boxes: Box[]): Promise<Blob> {
  const scale = Math.min(1, 1400 / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#111';
  for (const b of boxes) ctx.fillRect(b.x * scale - 3, b.y * scale - 3, b.w * scale + 6, b.h * scale + 6);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not save the image.'))), 'image/jpeg', 0.8));
}
