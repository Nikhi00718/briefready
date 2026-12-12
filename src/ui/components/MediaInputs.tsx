// Add voice notes and screenshots to the client message (docs/MEDIA.md). Voice notes are transcribed by
// the speech service only when added here; screenshots are read in this browser and their personal
// details covered before anything is kept.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { clock, type InputSource } from '../../engine';
import { OCR_LANGS } from '../../ocrLangs';
import { readScreenshot, transcribe, voiceEnabled } from '../media';
import { useToast } from '../util';

const CoverTool = lazy(() => import('./CoverTool').then((m) => ({ default: m.CoverTool })));

export interface MediaItem {
  source: InputSource;
  blob: Blob;
}

export function MediaInputs({ items, onChange, onBusy }: { items: MediaItem[]; onChange: (m: MediaItem[]) => void; onBusy: (busy: boolean) => void }) {
  const toast = useToast();
  const [voiceOn, setVoiceOn] = useState<boolean | null>(null);
  const [ocrLang, setOcrLang] = useState(() => {
    const l = localStorage.getItem('briefready.v1.ocrLang');
    return OCR_LANGS.some(([c]) => c === l) ? l! : 'hin';
  });
  const [covering, setCovering] = useState<MediaItem | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const voiceRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    voiceEnabled().then(setVoiceOn);
  }, []);

  async function add(kind: 'audio' | 'image', file: File) {
    // One past the highest number in use: after a removal, counting would reuse a name and its stored file.
    const n = Math.max(0, ...items.filter((i) => i.source.kind === kind).map((i) => Number(i.source.id.slice(2)) || 0)) + 1;
    onBusy(true);
    try {
      if (kind === 'audio') {
        if (file.size > 4 * 1024 * 1024) throw new Error('That voice note is too large (4 MB at most).');
        setWorking(`Transcribing voice note ${n}…`);
        const source = await transcribe(file, n);
        onChange([...items, { source, blob: file }]);
      } else {
        setWorking(`Reading screenshot ${n}…`);
        const { source, image } = await readScreenshot(file, n, (p) => setWorking(`Reading screenshot ${n}… ${Math.round(p * 100)}%`), ocrLang);
        if (!source.text.trim()) throw new Error('No text was found in that screenshot.');
        onChange([...items, { source, blob: image }]);
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'That file could not be read.');
    } finally {
      setWorking(null);
      onBusy(false);
    }
  }

  return (
    <div className="media-inputs">
      <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" className="btn sm" disabled={!voiceOn || Boolean(working)} onClick={() => voiceRef.current?.click()} title={voiceOn === false ? 'Voice notes are not switched on for this site yet.' : undefined}>
          Add a voice note
        </button>
        <button type="button" className="btn sm" disabled={Boolean(working)} onClick={() => imageRef.current?.click()}>
          Add a screenshot
        </button>
        <button
          type="button"
          className="btn sm ghost"
          disabled={Boolean(working)}
          title="A made-up client chat, to see screenshot reading without your own file"
          onClick={async () => {
            const blob = await fetch('/samples/chat-screenshot.png').then((r) => r.blob());
            await add('image', new File([blob], 'sample-chat.png', { type: 'image/png' }));
          }}
        >
          Try a sample screenshot
        </button>
        <select
          className="select ocr-lang"
          value={ocrLang}
          aria-label="Language of the text in the screenshot"
          title="The script in the screenshot. Chats typed in English letters work with any choice."
          onChange={(e) => {
            setOcrLang(e.target.value);
            localStorage.setItem('briefready.v1.ocrLang', e.target.value);
          }}
        >
          {OCR_LANGS.map(([code, label]) => (
            <option key={code} value={code}>
              Screenshot: English + {label}
            </option>
          ))}
        </select>
        {working && <span className="small muted" role="status">{working}</span>}
        <input ref={voiceRef} type="file" accept="audio/*,.opus,.ogg,.m4a,.mp3,.wav" hidden onChange={(e) => e.target.files?.[0] && add('audio', e.target.files[0]).then(() => (e.target.value = ''))} />
        <input ref={imageRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && add('image', e.target.files[0]).then(() => (e.target.value = ''))} />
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
      <p className="tiny muted">
        Screenshots are read in this browser; phone numbers, emails and UPI IDs are covered before the image is kept. Cover faces and names yourself with the button.{' '}
        {voiceOn === false ? 'Voice notes are not switched on for this site yet.' : 'A voice note is sent to the speech service only when you add it, to get its words and their timings.'} Every requirement still needs the client's words: from a voice note it plays the moment, from a screenshot it shows the place.
      </p>
    </div>
  );
}
