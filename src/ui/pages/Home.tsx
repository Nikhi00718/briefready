import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { analyze, joinMessages, MAX_INPUT_CHARS, parseChatExport, PROJECT_TYPES, template, waitingBoard, clientKey, type Brief, type ProjectType } from '../../engine';
import { CHANGED, loadRates, store, touchSettings, type BriefSummary } from '../../storage/store';
import { go } from '../router';
import { SAMPLES } from '../samples';
import { Aurora } from '../components/Aurora';
import { WaitingBoard } from '../components/WaitingBoard';
import type { MediaItem } from '../components/MediaInputs';
import { saveMedia } from '../../storage/media';
import { timeAgo, useToast } from '../util';

const ArrivedReplies = lazy(() => import('../components/Arrived').then((m) => ({ default: m.ArrivedReplies })));
const Tour = lazy(() => import('../components/Tour').then((m) => ({ default: m.Tour })));
const SyncCard = lazy(() => import('../components/SyncCard').then((m) => ({ default: m.SyncCard })));
// Voice notes and screenshots load on demand (the OCR engine is fetched only when a screenshot is added).
const MediaInputs = lazy(() => import('../components/MediaInputs').then((m) => ({ default: m.MediaInputs })));

type Filter = 'all' | 'review' | 'client' | 'ready';

const NEXT_STEP: Record<BriefSummary['state'], string> = {
  'awaiting-approval': 'Review questions',
  'awaiting-client': "Add client's reply",
  ready: 'View brief',
  'round-limit': 'Settle the rest',
  stopped: 'Open brief',
  'quote-ready': 'Send your quote',
};

function bucket(b: BriefSummary): Exclude<Filter, 'all'> {
  if (b.readiness.label === 'AGREED' || b.state === 'ready' || b.state === 'quote-ready') return 'ready';
  if (b.state === 'awaiting-client') return 'client';
  return 'review';
}

const STATE_LABEL: Record<BriefSummary['state'], string> = {
  'awaiting-approval': 'Needs your OK',
  'awaiting-client': 'Waiting for client',
  ready: 'Ready',
  'round-limit': 'Your call',
  stopped: 'Stopped',
  'quote-ready': 'Ready to quote',
};

export function Home() {
  const toast = useToast();
  const [text, setText] = useState('');
  const [type, setType] = useState<ProjectType | 'auto'>('auto');
  const [clientName, setClientName] = useState('');
  const [freelancerName, setFreelancerName] = useState(() => localStorage.getItem('briefready.name') ?? '');
  const [showMore, setShowMore] = useState(false);
  const [moreExamples, setMoreExamples] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [briefs, setBriefs] = useState<BriefSummary[]>(() => store.list());
  // Voice notes and screenshots added to this message (docs/MEDIA.md).
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [mediaBusy, setMediaBusy] = useState(false);
  // Waiting-on board: every brief's open requests to the client (docs/FOLLOWUPS.md).
  const full = useMemo(() => new Map(briefs.map((s) => [s.id, store.get(s.id)] as const).filter((e): e is [string, Brief] => e[1] !== null)), [briefs]);
  const waiting = useMemo(() => waitingBoard([...full.values()]), [full]);
  // Client memory (docs/CLIENTS.md): earlier briefs for the name typed here.
  const returning = useMemo(() => {
    const k = clientKey(clientName);
    return k ? [...full.values()].filter((b) => clientKey(b.clientName) === k).length : 0;
  }, [clientName, full]);
  const chat = useMemo(() => parseChatExport(text), [text]);
  const [keep, setKeep] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (chat.isExport) setKeep(new Set(chat.senders.filter((s) => !/^(me|you)$/i.test(s.name)).map((s) => s.name)));
  }, [chat.isExport, chat.senders.map((s) => s.name).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  // Briefs can change from another device (sync) or a reply page: keep the lists current.
  useEffect(() => {
    const on = () => setBriefs(store.list());
    addEventListener(CHANGED, on);
    return () => removeEventListener(CHANGED, on);
  }, []);

  useEffect(() => {
    if (window.location.hash.includes('briefs')) document.getElementById('briefs')?.scrollIntoView();
  }, []);

  const input = chat.isExport ? joinMessages(chat, keep) : text;

  // The demo workspace: sample briefs at different stages, instead of a demo login (there are no accounts).
  async function openDemo() {
    const { buildDemo } = await import('../demo');
    for (const b of buildDemo(localStorage.getItem('briefready.name') || 'Demo Freelancer').reverse()) store.save(b);
    setBriefs(store.list());
    toast('Demo workspace ready: three sample briefs at different stages.');
    setTimeout(() => document.querySelector('.wait-list, #briefs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  }
  const demoCount = briefs.filter((b) => b.id.startsWith('demo_')).length;

  async function review(e?: React.FormEvent) {
    e?.preventDefault();
    if (!input.trim() && !media.length) {
      toast('Paste a client message, add a voice note or screenshot, or try an example.');
      return;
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
    go(`/b/${brief.id}`);
  }

  function tryExample(id: string) {
    const s = SAMPLES.find((x) => x.id === id)!;
    setText(s.text);
    setType('auto');
  }

  const FILTERS: [Filter, string][] = [
    ['all', 'All'],
    ['review', 'Needs your OK'],
    ['client', 'Waiting for client'],
    ['ready', 'Ready or agreed'],
  ];
  const q = query.trim().toLowerCase();
  const shown = briefs.filter((b) => (filter === 'all' || bucket(b) === filter) && (!q || b.title.toLowerCase().includes(q)));
  const examples = moreExamples ? SAMPLES : SAMPLES.slice(0, 4);

  return (
    <>
      <section className="hero">
        <Aurora />
        <div className="hero-copy">
          <p className="slogan">
            <span className="dot" aria-hidden="true" />
            <b>AI reads</b> · <b>code verifies</b> · <b>people decide</b>
          </p>
          <h1>
            Turn a vague client message into <em>a brief you can trust.</em>
          </h1>
          <p className="lede">Every requirement keeps a receipt: the client's own words. You see what is confirmed, what is unclear and what was never said.</p>
          <div className="hero-cta">
            <button type="button" className="btn primary" onClick={() => document.getElementById('msg')?.focus()}>
              Start a brief
            </button>
            <a className="btn outline" href="#/how">
              How it works
            </a>
            <button type="button" className="btn outline" onClick={openDemo} title="No sign-in: three sample briefs at different stages">
              Open the demo workspace
            </button>
          </div>
          <div className="preview" aria-label="Example: what BriefReady makes of a message">
            <p className="said">
              <span className="who">Client wrote</span>
              “I need a website for my bakery, <mark>quickly</mark> please. It should have <mark className="ok">online ordering</mark>. Budget is <mark>around ₹25k</mark>.”
            </p>
            <ul>
              <li>
                <span className="tag confirmed">✓ Confirmed</span>
                <span>Online ordering — “online ordering”</span>
              </li>
              <li>
                <span className="tag unclear">? Unclear</span>
                <span>Deadline — “quickly”: 1 week, or 2–4 weeks?</span>
              </li>
              <li>
                <span className="tag missing">▢ Missing</span>
                <span>Payment terms, rounds of changes</span>
              </li>
            </ul>
          </div>
        </div>
        <form className="card composer" onSubmit={review}>
          <label htmlFor="msg" className="composer-head">
            <strong>Client message</strong> <span className="muted small">WhatsApp, email, a DM, or a pasted chat export</span>
          </label>
          <textarea
            id="msg"
            className="textarea mt"
            value={text}
            maxLength={MAX_INPUT_CHARS * 2}
            placeholder="e.g. Hi! I need a website for my bakery, quickly please. It should have online ordering…"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) review();
            }}
          />
          <div className="examples">
            <span className="small muted">Try an example:</span>
            {examples.map((s) => (
              <button type="button" key={s.id} className="chip" onClick={() => tryExample(s.id)}>
                {s.label}
              </button>
            ))}
            {!moreExamples && (
              <button type="button" className="btn ghost sm" onClick={() => setMoreExamples(true)}>
                More
              </button>
            )}
          </div>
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
            <div className="row mt">
              <label className="field grow">
                Client name (optional)
                <input className="input" value={clientName} onChange={(e) => setClientName(e.target.value)} maxLength={80} />
                {returning > 0 && (
                  <span className="hint" role="status">
                    Returning client: {returning} earlier brief{returning === 1 ? '' : 's'}. What you agreed before will be offered on the brief.
                  </span>
                )}
              </label>
              <label className="field grow">
                Your name (shown to the client)
                <input className="input" value={freelancerName} onChange={(e) => setFreelancerName(e.target.value)} maxLength={80} />
              </label>
            </div>
          )}
          <Suspense fallback={null}>
            <MediaInputs items={media} onChange={setMedia} onBusy={setMediaBusy} />
          </Suspense>
          <div className="toolbar">
            <label className="small muted" htmlFor="ptype">
              Project type
            </label>
            <select id="ptype" className="select" value={type} onChange={(e) => setType(e.target.value as ProjectType | 'auto')}>
              <option value="auto">Detect automatically</option>
              {PROJECT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {template(t).label}
                </option>
              ))}
            </select>
            <button type="button" className="btn ghost sm" onClick={() => setShowMore(!showMore)}>
              {showMore ? 'Hide names' : 'Add names'}
            </button>
            <span className="grow" />
            <button type="submit" className="btn primary big" disabled={(!input.trim() && !media.length) || mediaBusy}>
              Review message →
            </button>
          </div>
          <div className="assure">
            <span className="grow">Read in your browser. The text is sent out only if you run the AI second read, and a voice note only when you add it.</span>
            <span className="tiny">
              {input.length.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()}
            </span>
          </div>
        </form>
      </section>

      <Suspense fallback={null}>
        <Tour onDemo={openDemo} />
      </Suspense>

      <section className="steps" aria-label="How it works">
        <div className="step">
          <div className="num">01 · READ</div>
          <h3>Paste once</h3>
          <p>Rules read the message on your device and mask personal details.</p>
        </div>
        <div className="step">
          <div className="num">02 · VERIFY</div>
          <h3>Every fact has a receipt</h3>
          <p>Only items backed by the client's exact words are confirmed.</p>
        </div>
        <div className="step">
          <div className="num">03 · ASK</div>
          <h3>Five questions at most</h3>
          <p>Ranked by what moves the price and timeline. You approve first.</p>
        </div>
        <div className="step">
          <div className="num">04 · UPDATE</div>
          <h3>Client taps, brief fills in</h3>
          <p>A one-tap answer link, no login. Answers become confirmed items.</p>
        </div>
      </section>

      <Suspense fallback={null}>
        <ArrivedReplies briefs={[...new Set(waiting.map((w) => w.briefId))].map((id) => full.get(id)!).filter(Boolean)} />
      </Suspense>

      <WaitingBoard
        items={waiting}
        briefs={full}
        onUpdate={(b) => {
          store.save(b);
          setBriefs(store.list());
        }}
      />

      <section id="briefs" className="section">
        <div className="section-head">
          <h2>
            Your briefs{briefs.length > 0 && <span className="count">{briefs.length}</span>}
          </h2>
          <span className="hint">Saved in this browser.</span>
          <span className="grow" />
          {demoCount === 0 ? (
            <button className="btn sm" onClick={openDemo}>
              Open the demo workspace
            </button>
          ) : (
            <button
              className="btn ghost sm"
              onClick={() => {
                for (const b of briefs) if (b.id.startsWith('demo_')) store.remove(b.id);
                setBriefs(store.list());
                toast('Demo briefs removed.');
              }}
            >
              Remove demo briefs
            </button>
          )}
          {briefs.length > 0 && (
            <button
              className="btn ghost danger sm"
              onClick={() => {
                if (window.confirm('Delete every brief saved in this browser? This cannot be undone.')) {
                  store.wipe();
                  setBriefs([]);
                  toast('All briefs deleted from this browser.');
                }
              }}
            >
              Wipe all
            </button>
          )}
        </div>
        {briefs.length === 0 ? (
          <p className="empty">No briefs yet. Paste a message above, try an example, or open the demo workspace to see briefs at every stage.</p>
        ) : (
          <>
            <div className="library-tools">
              {briefs.length > 4 && (
                <input className="input" type="search" placeholder="Search briefs" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search briefs" />
              )}
              {FILTERS.map(([id, label]) => {
                const n = id === 'all' ? briefs.length : briefs.filter((b) => bucket(b) === id).length;
                if (id !== 'all' && n === 0) return null;
                return (
                  <button key={id} className={`chip ${filter === id ? 'on' : ''}`} aria-pressed={filter === id} onClick={() => setFilter(id)}>
                    {label} · {n}
                  </button>
                );
              })}
            </div>
            {shown.length === 0 ? (
              <p className="empty">No briefs match.</p>
            ) : (
              <ul className="library">
                {shown.map((b) => (
                  <li key={b.id}>
                    <a className="lib-row" href={`#/b/${b.id}`}>
                      <div style={{ minWidth: 0 }}>
                        <div className="t">{b.title}</div>
                        <div className="meta">
                          <span>{template(b.projectType).label}</span>
                          <span>
                            {b.readiness.settled}/{b.readiness.total} settled
                          </span>
                          <span className="tag neutral">{b.readiness.label === 'AGREED' ? 'Agreed' : STATE_LABEL[b.state]}</span>
                          <span>
                            Updated {timeAgo(b.updatedAt)}
                            {b.round ? ` · round ${b.round}` : ''}
                          </span>
                        </div>
                      </div>
                      <span className="next">{b.readiness.label === 'AGREED' ? 'View brief' : NEXT_STEP[b.state]} →</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <Suspense fallback={null}>
        <SyncCard onSynced={() => setBriefs(store.list())} />
      </Suspense>
    </>
  );
}
