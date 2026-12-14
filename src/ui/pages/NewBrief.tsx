import { useEffect, useMemo, useState } from 'react';
import { analyze, joinMessages, MAX_INPUT_CHARS, parseChatExport, PROJECT_TYPES, template, type ProjectType } from '../../engine';
import { isSaved, store, type BriefSummary } from '../../storage/store';
import { go } from '../router';
import { SAMPLES } from '../samples';
import { Icon, scrollToId, timeAgo, useToast } from '../util';

const STATE_LABEL: Record<BriefSummary['state'], string> = {
  'awaiting-approval': 'Needs your OK',
  'awaiting-client': 'Waiting for client',
  ready: 'Ready',
  'round-limit': 'Your call',
  stopped: 'Stopped',
};

export function NewBrief({ section }: { section?: 'briefs' }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [type, setType] = useState<ProjectType | 'auto'>('auto');
  const [clientName, setClientName] = useState('');
  const [freelancerName, setFreelancerName] = useState(() => localStorage.getItem('briefready.name') ?? '');
  const [showMore, setShowMore] = useState(false);
  const [briefs, setBriefs] = useState<BriefSummary[]>(() => store.list());
  const chat = useMemo(() => parseChatExport(text), [text]);
  const [keep, setKeep] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (chat.isExport) setKeep(new Set(chat.senders.filter((s) => !/^(me|you)$/i.test(s.name)).map((s) => s.name)));
  }, [chat.isExport, chat.senders.map((s) => s.name).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (section) scrollToId(section);
  }, [section]);

  const input = chat.isExport ? joinMessages(chat, keep) : text;

  /** Reads the message and stores the brief. Null when there is nothing to read or it could not be stored. */
  function create() {
    if (!input.trim()) {
      toast('Paste a client message first, or try an example.');
      return null;
    }
    if (freelancerName) localStorage.setItem('briefready.name', freelancerName);
    const brief = analyze({ text: input, projectType: type, clientName: clientName || (chat.isExport ? [...keep][0] : ''), freelancerName });
    store.save(brief);
    if (!isSaved(brief)) {
      toast('Could not save. This browser is blocking storage, or it is full.');
      return null;
    }
    return brief;
  }

  function review(e?: React.FormEvent) {
    e?.preventDefault();
    const brief = create();
    if (brief) go(`/b/${brief.id}`);
  }

  // Keep the brief for later without opening it: it joins the list below and the box is free again.
  function saveForLater() {
    const brief = create();
    if (!brief) return;
    setText('');
    setClientName('');
    setType('auto');
    setBriefs(store.list());
    toast(`Saved “${brief.title}” to My briefs.`);
    scrollToId('briefs');
  }

  function tryExample(id: string) {
    const s = SAMPLES.find((x) => x.id === id)!;
    setText(s.text);
    setType('auto');
  }

  const groups: [string, BriefSummary[]][] = [
    ['Needs your OK', briefs.filter((b) => b.state === 'awaiting-approval' || b.state === 'round-limit' || b.state === 'stopped')],
    ['Waiting for the client', briefs.filter((b) => b.state === 'awaiting-client')],
    ['Ready or agreed', briefs.filter((b) => b.state === 'ready')],
  ];

  return (
    <>
      <section className="hero">
        <div>
          <h1>New brief</h1>
          <p className="lede">Paste the client's message and review it. You can edit everything afterwards.</p>
        </div>
        <form className="card composer" onSubmit={review}>
          <label htmlFor="msg">
            <strong>Client message</strong> <span className="muted small">from WhatsApp, email, a DM, or a pasted chat export</span>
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
            {SAMPLES.map((s) => (
              <button type="button" key={s.id} className="chip" onClick={() => tryExample(s.id)}>
                {s.label}
              </button>
            ))}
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
              </label>
              <label className="field grow">
                Your name (shown to the client)
                <input className="input" value={freelancerName} onChange={(e) => setFreelancerName(e.target.value)} maxLength={80} />
              </label>
            </div>
          )}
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
            <span className="tiny muted">{input.length.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()}</span>
            <button type="button" className="btn outline big" disabled={!input.trim()} onClick={saveForLater}>
              Save for later
            </button>
            <button type="submit" className="btn primary big" disabled={!input.trim()}>
              Review message <Icon.arrow />
            </button>
          </div>
        </form>
      </section>

      <section id="briefs" className="section">
        <div className="section-head">
          <h2>Your briefs</h2>
          <span className="hint">Saved only in this browser.</span>
          <span className="grow" />
          {briefs.length > 0 && (
            <button
              className="btn danger sm"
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
          <p className="muted">No briefs yet. Paste a message above or try an example.</p>
        ) : (
          <div className="board">
            {groups.map(([title, list]) => (
              <div className="board-col" key={title}>
                <h3>
                  {title} ({list.length})
                </h3>
                {list.map((b) => (
                  <a className="brief-card" key={b.id} href={`#/b/${b.id}`}>
                    <div className="t">{b.title}</div>
                    <div className="row small muted">
                      <span>{template(b.projectType).label}</span>·<span>{b.readiness.settled}/{b.readiness.total} settled</span>·
                      <span className="tag neutral">{b.readiness.label === 'AGREED' ? 'Agreed' : STATE_LABEL[b.state]}</span>
                    </div>
                    <div className="tiny muted">Updated {timeAgo(b.updatedAt)}{b.round ? ` · round ${b.round}` : ''}</div>
                  </a>
                ))}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
