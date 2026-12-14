import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { analyze, joinMessages, MAX_INPUT_CHARS, parseChatExport, PROJECT_TYPES, template, clientKey, type Brief, type ProjectType } from '../../engine';
import { isSaved, loadRates, store, touchSettings } from '../../storage/store';
import { go } from '../router';
import { openDemo } from '../openDemo';
import { SAMPLES } from '../samples';
import type { MediaItem } from '../components/MediaInputs';
import { saveMedia } from '../../storage/media';
import { OCR_LANGS } from '../../ocrLangs';
import { Icon, timeAgo, useToast } from '../util';

const Tour = lazy(() => import('../components/Tour').then((m) => ({ default: m.Tour })));
// Voice notes and screenshots load on demand (the OCR engine is fetched only when a screenshot is added).
const MediaInputs = lazy(() => import('../components/MediaInputs').then((m) => ({ default: m.MediaInputs })));

export function NewBrief() {
  const toast = useToast();
  const [text, setText] = useState('');
  const [type, setType] = useState<ProjectType | 'auto'>('auto');
  const [clientName, setClientName] = useState('');
  const [freelancerName, setFreelancerName] = useState(() => localStorage.getItem('briefready.name') ?? '');
  const [showMore, setShowMore] = useState(false);
  const [ocrLang, setOcrLang] = useState(() => localStorage.getItem('briefready.v1.ocrLang') ?? 'hin');
  const [moreExamples, setMoreExamples] = useState(false);
  // Voice notes and screenshots added to this message (docs/MEDIA.md).
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [sample, setSample] = useState(0); // goes up by one for each tap on the sample screenshot
  const [recent] = useState(() => store.list().slice(0, 3));
  // Client memory (docs/CLIENTS.md): earlier briefs for the name typed here.
  const returning = useMemo(() => {
    const k = clientKey(clientName);
    return k ? store.all().filter((b) => clientKey(b.clientName) === k).length : 0;
  }, [clientName]);
  const chat = useMemo(() => parseChatExport(text), [text]);
  const [keep, setKeep] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (chat.isExport) setKeep(new Set(chat.senders.filter((s) => !/^(me|you)$/i.test(s.name)).map((s) => s.name)));
  }, [chat.isExport, chat.senders.map((s) => s.name).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  const input = chat.isExport ? joinMessages(chat, keep) : text;

  /** Reads the message and stores the brief. Null when there is nothing to read or it could not be stored. */
  async function create(): Promise<Brief | null> {
    if (!input.trim() && !media.length) {
      toast('Paste a client message, add a voice note or screenshot, or try an example.');
      return null;
    }
    if (freelancerName && freelancerName !== localStorage.getItem('briefready.name')) {
      localStorage.setItem('briefready.name', freelancerName);
      touchSettings();
    }
    const args = { text: input, projectType: type, clientName: clientName || (chat.isExport ? [...keep][0] : ''), freelancerName, sources: media.map((m) => m.source) };
    let brief = analyze(args);
    // Use the freelancer's saved rates for this project type in the Live Rupee Quote.
    const rates = loadRates(brief.projectType);
    if (rates) brief = analyze({ ...args, rates });
    store.save(brief);
    // Keep each recording and (covered) screenshot next to the brief, so its receipts can play or show it.
    await Promise.all(media.map((m) => saveMedia(brief.id, m.source.id, m.blob).catch(() => undefined)));
    if (!isSaved(brief)) {
      toast('Could not save. This browser is blocking storage, or it is full.');
      return null;
    }
    return brief;
  }

  async function review(e?: React.FormEvent) {
    e?.preventDefault();
    const brief = await create();
    if (brief) go(`/b/${brief.id}`);
  }

  // Keep the brief for later without opening it: it joins the list on My briefs.
  async function saveForLater() {
    const brief = await create();
    if (!brief) return;
    toast(`Saved “${brief.title}” to My briefs.`);
    go('/briefs');
  }

  function tryExample(id: string) {
    const s = SAMPLES.find((x) => x.id === id)!;
    setText(s.text);
    setType('auto');
  }

  const empty = !text && !media.length && !mediaBusy;
  const ready = (Boolean(input.trim()) || media.length > 0) && !mediaBusy;
  const examples = moreExamples ? SAMPLES : SAMPLES.slice(0, 3);

  return (
    <>
      <section className="new-brief">
        <div className="page-head">
          <h1>New brief</h1>
        </div>
        <p className="lede">Paste what your client sent. You'll see what's clear, what isn't, and what to ask.</p>
        <form className="card composer" onSubmit={review}>
          <label htmlFor="msg" className="composer-head">
            <strong>Client message</strong>
          </label>
          <div className="msg-box">
          <textarea
            id="msg"
            className="textarea"
            value={text}
            maxLength={MAX_INPUT_CHARS * 2}
            placeholder="Paste a WhatsApp message, email or DM here"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) review();
            }}
          />
          <Suspense fallback={<div className="media-inputs" />}>
            <MediaInputs items={media} onChange={setMedia} onBusy={setMediaBusy} sample={sample}>
              {text && (
                <>
                  <span className="tiny muted count-chars">
                    {input.length.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()}
                  </span>
                  <button type="button" className="btn ghost sm" onClick={() => setText('')}>
                    Clear
                  </button>
                </>
              )}
            </MediaInputs>
          </Suspense>
          </div>
          {/* Only while the box is empty: once there is a message, the next step is Review. */}
          {empty && (
            <div className="examples">
              <span className="small muted">No message yet? Try an example:</span>
              {examples.map((s) => (
                <button type="button" key={s.id} className="chip" onClick={() => tryExample(s.id)}>
                  {s.label}
                </button>
              ))}
              {moreExamples ? (
                <button type="button" className="chip" title="A made-up client chat, to see screenshot reading without your own file" onClick={() => setSample(sample + 1)}>
                  Sample screenshot
                </button>
              ) : (
                <button type="button" className="btn ghost sm" onClick={() => setMoreExamples(true)}>
                  More
                </button>
              )}
            </div>
          )}
          {chat.isExport && (
            <div className="notice info mt">
              <strong>WhatsApp chat export detected.</strong> Timestamps and media lines are removed. Keep messages from:{' '}
              {chat.senders.map((s) => (
                <button
                  type="button"
                  key={s.name}
                  className={`chip ${keep.has(s.name) ? 'on' : ''}`}
                  aria-pressed={keep.has(s.name)}
                  onClick={() => {
                    const n = new Set(keep);
                    if (n.has(s.name)) n.delete(s.name);
                    else n.add(s.name);
                    setKeep(n);
                  }}
                >
                  {keep.has(s.name) ? '✓ ' : ''}
                  {s.name} ({s.messages})
                </button>
              ))}
            </div>
          )}
          {showMore && (
            <div className="options mt">
              <label className="field">
                Project type
                <select className="select" value={type} onChange={(e) => setType(e.target.value as ProjectType | 'auto')}>
                  <option value="auto">Detect automatically</option>
                  {PROJECT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {template(t).label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field" title="The script in the screenshot. Chats typed in English letters work with any choice.">
                Screenshot language
                <select
                  className="select"
                  value={ocrLang}
                  onChange={(e) => {
                    setOcrLang(e.target.value);
                    localStorage.setItem('briefready.v1.ocrLang', e.target.value);
                  }}
                >
                  {OCR_LANGS.map(([code, label]) => (
                    <option key={code} value={code}>
                      English + {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Client name
                <input className="input" value={clientName} onChange={(e) => setClientName(e.target.value)} maxLength={80} placeholder="Optional" />
                {returning > 0 && (
                  <span className="hint" role="status">
                    Returning client: {returning} earlier brief{returning === 1 ? '' : 's'}. What you agreed before will be offered.
                  </span>
                )}
              </label>
              <label className="field">
                Your name (shown to the client)
                <input className="input" value={freelancerName} onChange={(e) => setFreelancerName(e.target.value)} maxLength={80} />
              </label>
            </div>
          )}
          <div className="toolbar">
            <button type="button" className="btn ghost sm" aria-expanded={showMore} onClick={() => setShowMore(!showMore)}>
              {showMore ? 'Hide details' : '+ Add details'}
              {!showMore && type !== 'auto' ? ` · ${template(type).label}` : ''}
            </button>
            <span className="grow" />
            <button type="button" className="btn outline big save" disabled={!ready} onClick={saveForLater}>
              Save for later
            </button>
            <button type="submit" className="btn primary big" disabled={!ready}>
              Review message <Icon.arrow />
            </button>
          </div>
        </form>
        <p className="assure">Read in your browser. Text leaves it only for the AI second read; a voice note only when you add it.</p>
        {recent.length > 0 && (
          <section className="recent" aria-labelledby="recent">
            <div className="section-head">
              <h2 id="recent">Recent briefs</h2>
              <span className="grow" />
              <a className="btn ghost sm" href="#/briefs">
                See all
              </a>
            </div>
            <ul>
              {recent.map((b) => (
                <li key={b.id}>
                  <a href={`#/b/${b.id}`}>
                    <strong>{b.title}</strong>
                    <span className="small muted">{timeAgo(b.updatedAt)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </section>

      <Suspense fallback={null}>
        <Tour onDemo={async () => toast(await openDemo())} />
      </Suspense>
    </>
  );
}
