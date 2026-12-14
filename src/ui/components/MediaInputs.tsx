// Add voice notes and screenshots to the client message (docs/MEDIA.md). Voice notes are transcribed by
// the speech service only when added here; screenshots are read in this browser and their personal
// details covered before anything is kept.
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { clock, type InputSource } from '../../engine';
import { OCR_LANGS } from '../../ocrLangs';
import { readScreenshot, transcribe, voiceEnabled } from '../media';
import { Icon, useToast } from '../util';

const CoverTool = lazy(() => import('./CoverTool').then((m) => ({ default: m.CoverTool })));

export interface MediaItem {
  source: InputSource;
  blob: Blob;
}

export const OCR_LANG_KEY = 'briefready.v1.ocrLang';

/** The script chosen for screenshots (set in the message options); Hindi by default. */
function ocrLang(): string {
  try {
    const l = localStorage.getItem(OCR_LANG_KEY);
    return OCR_LANGS.some(([c]) => c === l) ? l! : 'hin';
  } catch {
    return 'hin';
  }
}

// Long enough for a client's voice note, small enough for the speech service's 4 MB limit.
const MAX_RECORD_SECONDS = 180;

export function MediaInputs({ items, onChange, onBusy, sample, children }: { items: MediaItem[]; onChange: (m: MediaItem[]) => void; onBusy: (busy: boolean) => void; sample: number; children?: ReactNode }) {
  const toast = useToast();
  const [voiceOn, setVoiceOn] = useState<boolean | null>(null);
  const [covering, setCovering] = useState<MediaItem | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [recording, setRecording] = useState<{ stop: () => void; seconds: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // The latest list, for handlers attached once (paste and drop on the whole message box).
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    voiceEnabled().then(setVoiceOn);
  }, []);

  async function add(kind: 'audio' | 'image', file: File) {
    const items = itemsRef.current;
    // One past the highest number in use: after a removal, counting would reuse a name and its stored file.
    const n = Math.max(0, ...items.filter((i) => i.source.kind === kind).map((i) => Number(i.source.id.slice(2)) || 0)) + 1;
    onBusy(true);
    try {
      if (kind === 'audio') {
        if (!(await voiceEnabled())) throw new Error('Voice notes are not switched on for this site yet.');
        if (file.size > 4 * 1024 * 1024) throw new Error('That voice note is too large (4 MB at most).');
        setWorking(`Transcribing voice note ${n}…`);
        const source = await transcribe(file, n);
        if (!source.text.trim()) throw new Error('No words were heard in that voice note.');
        onChange([...itemsRef.current, { source, blob: file }]);
      } else {
        setWorking(`Reading screenshot ${n}…`);
        const { source, image } = await readScreenshot(file, n, (p) => setWorking(`Reading screenshot ${n}… ${Math.round(p * 100)}%`), ocrLang());
        if (!source.text.trim()) throw new Error('No text was found in that screenshot.');
        onChange([...itemsRef.current, { source, blob: image }]);
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'That file could not be read.');
    } finally {
      setWorking(null);
      onBusy(false);
    }
  }

  /** Voice notes and screenshots, from the file picker, a drop or a paste. Other files are skipped. */
  async function addFiles(files: File[]) {
    const usable = files.filter((f) => /^(audio|image)\//.test(f.type) || /\.(opus|ogg|m4a|mp3|wav|webm)$/i.test(f.name));
    if (!usable.length) {
      if (files.length) toast('Add a voice note (audio) or a screenshot (image).');
      return;
    }
    for (const f of usable.slice(0, 5)) await add(f.type.startsWith('image/') ? 'image' : 'audio', f);
  }

  // "Sample screenshot" among the examples: a made-up client chat, read like any other picture.
  useEffect(() => {
    if (!sample) return;
    void fetch('/samples/chat-screenshot.png')
      .then((r) => r.blob())
      .then((blob) => add('image', new File([blob], 'sample-chat.png', { type: 'image/png' })))
      .catch(() => toast('The sample could not be loaded. Check your connection.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sample]);

  // Drop or paste a screenshot or voice note anywhere on the message box.
  useEffect(() => {
    const form = boxRef.current?.closest('form');
    if (!form) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (!files.length) return;
      e.preventDefault();
      void addFiles(files);
    };
    const onOver = (e: DragEvent) => {
      if (![...(e.dataTransfer?.types ?? [])].includes('Files')) return;
      e.preventDefault();
      setDragging(true);
    };
    const onLeave = (e: DragEvent) => {
      if (!form.contains(e.relatedTarget as Node | null)) setDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      const files = [...(e.dataTransfer?.files ?? [])];
      setDragging(false);
      if (!files.length) return;
      e.preventDefault();
      void addFiles(files);
    };
    form.addEventListener('paste', onPaste);
    form.addEventListener('dragover', onOver);
    form.addEventListener('dragleave', onLeave);
    form.addEventListener('drop', onDrop);
    return () => {
      form.removeEventListener('paste', onPaste);
      form.removeEventListener('dragover', onOver);
      form.removeEventListener('dragleave', onLeave);
      form.removeEventListener('drop', onDrop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    boxRef.current?.closest('form')?.classList.toggle('dropping', dragging);
  }, [dragging]);

  /** Record a voice note here, for a client sitting with you or a call on speaker. */
  async function record() {
    // Ask again here: the first check may have run before the connection was up.
    const on = voiceOn || (await voiceEnabled());
    setVoiceOn(on);
    if (!on) {
      toast('Voice notes are not switched on here: the server has no speech key. You can paste the text or add a screenshot.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast('This browser cannot record. Add the voice note as a file instead.');
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      toast('The microphone is blocked. Allow it in the browser, or add the voice note as a file.');
      return;
    }
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
    const rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
    const chunks: Blob[] = [];
    let seconds = 0;
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const timer = setInterval(() => {
      seconds += 1;
      if (seconds >= MAX_RECORD_SECONDS) rec.stop();
      else setRecording((r) => (r ? { ...r, seconds } : r));
    }, 1000);
    rec.onstop = () => {
      clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      setRecording(null);
      const mime = (rec.mimeType || type || 'audio/webm').split(';')[0];
      const blob = new Blob(chunks, { type: mime });
      if (blob.size < 1000) return toast('That recording was empty.');
      void add('audio', new File([blob], `recording.${mime.includes('mp4') ? 'm4a' : mime.split('/')[1]}`, { type: mime }));
    };
    rec.start(1000);
    setRecording({ stop: () => rec.state !== 'inactive' && rec.stop(), seconds: 0 });
  }

  return (
    <div className="media-inputs" ref={boxRef}>
      <div className="media-row">
        {recording ? (
          <button type="button" className="btn sm rec-on" onClick={recording.stop}>
            <span className="rec-dot" aria-hidden="true" /> Stop recording · {clock(recording.seconds)}
          </button>
        ) : (
          <button type="button" className="btn ghost sm" disabled={Boolean(working)} onClick={record} title={voiceOn === false ? 'Voice notes are not switched on here' : 'Record the client, or a call on speaker'}>
            <span className="rec-dot" aria-hidden="true" /> Record
          </button>
        )}
        <button type="button" className="btn ghost sm" title="You can also drop or paste a file here" disabled={Boolean(working) || Boolean(recording)} onClick={() => fileRef.current?.click()}>
          <Icon.clip /> Add screenshot or voice note
        </button>
        {working && (
          <span className="small muted" role="status">
            {working}
          </span>
        )}
        {children && <span className="media-end">{children}</span>}
        <input
          ref={fileRef}
          type="file"
          accept="audio/*,image/*,.opus,.ogg,.m4a,.mp3,.wav"
          multiple
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            void addFiles(files);
          }}
        />
      </div>
      {items.length > 0 && (
        <ul className="media-list">
          {items.map((m) => (
            <li key={m.source.id}>
              <strong className="small">{m.source.name}</strong>
              <span className="tiny muted">
                {m.source.kind === 'audio' ? `${clock(m.source.duration ?? 0)} · ${m.source.words.length} words` : `${m.source.words.length} words read${m.source.redacted ? ` · ${m.source.redacted} personal detail${m.source.redacted === 1 ? '' : 's'} covered` : ''}`}
              </span>
              <span className="tiny media-preview">{m.source.text.slice(0, 160)}{m.source.text.length > 160 ? '…' : ''}</span>
              <span className="media-actions">
              {m.source.kind === 'image' && (
                <button type="button" className="btn sm" onClick={() => setCovering(m)}>
                  Cover a face or name
                </button>
              )}
              <button type="button" className="btn sm ghost" onClick={() => onChange(items.filter((x) => x !== m))} aria-label={`Remove ${m.source.name}`}>
                Remove
              </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {covering && (
        <Suspense fallback={null}>
          <CoverTool item={covering} onClose={() => setCovering(null)} onDone={(next) => onChange(items.map((x) => (x === covering ? next : x)))} />
        </Suspense>
      )}
    </div>
  );
}
