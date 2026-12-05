// Deliverables, Scope Fence, Decision Log, Scope Guard, exports and Agent Trace.
import { useState } from 'react';
import {
  addDeliverable,
  buildHandoff,
  checkChange,
  removeDeliverable,
  setDeliverable,
  setMeta,
  setScopeFence,
  template,
  toMarkdown,
  understoodMessage,
  type Brief,
} from '../../engine';
import { Markdown } from './Markdown';
import { copyText, download, Modal, slugify, useToast, whatsappUrl } from '../util';

type Update = (b: Brief) => void;

export function DeliverablesSection({ brief, update }: { brief: Brief; update: Update }) {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const list = brief.deliverables.filter((d) => d.text.trim());
  return (
    <section className="card section" id="deliverables">
      <div className="section-head">
        <h2>Deliverables checklist ({list.length})</h2>
        <span className="hint">One action per line, each traced to its source.</span>
      </div>
      <ul className="checklist">
        {list.length === 0 && <li className="muted small">Nothing to build is confirmed yet. Answers will add lines here.</li>}
        {list.map((d) => (
          <li key={d.id}>
            <input type="checkbox" checked={d.done} aria-label={`Done: ${d.text}`} onChange={(e) => update(setDeliverable(brief, d.id, { done: e.target.checked }))} />
            <div>
              {editing === d.id ? (
                <form
                  className="inline-edit"
                  onSubmit={(e) => {
                    e.preventDefault();
                    update(setDeliverable(brief, d.id, { text: draft }));
                    setEditing(null);
                  }}
                >
                  <input className="input" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus maxLength={200} aria-label="Deliverable" />
                  <button className="btn sm primary">Save</button>
                </form>
              ) : (
                <div className={d.done ? 'done' : ''}>{d.text}</div>
              )}
              {d.receipt && <div className="rcpt">← {d.receipt}</div>}
            </div>
            <div className="row">
              <button
                className="btn sm ghost"
                onClick={() => {
                  setEditing(d.id);
                  setDraft(d.text);
                }}
              >
                Edit
              </button>
              <button className="btn sm ghost danger" aria-label={`Remove ${d.text}`} onClick={() => update(removeDeliverable(brief, d.id))}>
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
      <form
        className="row mt"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          update(addDeliverable(brief, text.trim()));
          setText('');
        }}
      >
        <input className="input grow" style={{ width: 'auto' }} placeholder="Add a deliverable…" value={text} onChange={(e) => setText(e.target.value)} maxLength={200} />
        <button className="btn sm">Add</button>
      </form>
    </section>
  );
}

export function ScopeFenceSection({ brief, update }: { brief: Brief; update: Update }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(brief.scopeFence.join('\n'));
  return (
    <section className="card section" id="scope">
      <div className="section-head">
        <h2>Not included unless agreed</h2>
        <span className="hint">Scope Fence: say it now, avoid arguments later.</span>
        <span className="grow" />
        <button
          className="btn sm ghost"
          onClick={() => {
            setText(brief.scopeFence.join('\n'));
            setEditing(!editing);
          }}
        >
          {editing ? 'Cancel' : 'Edit'}
        </button>
      </div>
      {editing ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            update(setScopeFence(brief, text.split('\n')));
            setEditing(false);
          }}
        >
          <textarea className="textarea" rows={7} value={text} onChange={(e) => setText(e.target.value)} aria-label="One line per exclusion" />
          <button className="btn sm primary">Save</button>
        </form>
      ) : (
        <ul className="small">
          {brief.scopeFence.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function DecisionLog({ brief }: { brief: Brief }) {
  if (!brief.decisions.length) return null;
  const tpl = template(brief.projectType);
  return (
    <section className="card section" id="decisions">
      <div className="section-head">
        <h2>Decision log ({brief.decisions.length})</h2>
        <span className="hint">Answered once, never asked again.</span>
      </div>
      <ul className="items">
        {brief.decisions.map((d) => (
          <li className="item" key={d.id} style={{ gridTemplateColumns: 'auto 1fr' }}>
            <span className="tag blue">Round {d.round}</span>
            <div>
              <div className="label">
                {tpl.slots.find((s) => s.id === d.slot)?.label ?? d.slot}: {d.answer}
              </div>
              <div className="receipt">
                {d.question} · {d.by === 'client' ? 'client' : 'recorded by you'} · {new Date(d.at).toLocaleString()}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ScopeGuardPanel({ brief, update }: { brief: Brief; update: Update }) {
  const toast = useToast();
  const [msg, setMsg] = useState('');
  const last = brief.changeChecks[0];
  return (
    <section className="card section" id="scope-guard">
      <div className="section-head">
        <h2>Check a change request</h2>
        <span className="hint">Weeks later the client asks for a "small change"? Scope Guard checks it against this brief.</span>
      </div>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!msg.trim()) return;
          update(checkChange(brief, msg));
          setMsg('');
        }}
      >
        <textarea className="textarea" rows={3} placeholder="e.g. Can you also add delivery tracking and loyalty points? Small change only." value={msg} onChange={(e) => setMsg(e.target.value)} />
        <div className="row">
          <button className="btn sm primary" disabled={!msg.trim()}>
            Check against the brief
          </button>
          <button type="button" className="btn sm ghost" onClick={() => setMsg('Can you also add delivery tracking and loyalty points? Small change only.')}>
            Use an example
          </button>
        </div>
      </form>
      {last && (
        <div className="mt">
          <p className="small muted">“{last.message.slice(0, 200)}”</p>
          {last.outOfScope.map((o) => (
            <div key={o.label} className="row small">
              <span className="tag risk">New work</span> {o.label} <span className="muted">— “{o.quote}”</span>
            </div>
          ))}
          {last.inScope.map((o) => (
            <div key={o.label} className="row small">
              <span className="tag confirmed">{brief.readiness.label === 'AGREED' ? 'Already agreed' : 'Already in the brief'}</span> {o.label} <span className="muted">— matches “{o.matchedItem}”</span>
            </div>
          ))}
          {last.flags.map((f) => (
            <div key={f} className="row small">
              <span className="tag unclear">Watch</span> {f}
            </div>
          ))}
          <label className="field mt">
            Draft reply (edit before sending)
            <textarea className="textarea" rows={3} defaultValue={last.reply} key={last.id} id="scope-reply" />
          </label>
          <div className="row mt">
            <button
              className="btn sm"
              onClick={async () => {
                const v = (document.getElementById('scope-reply') as HTMLTextAreaElement).value;
                toast((await copyText(v)) ? 'Reply copied.' : 'Copy failed.');
              }}
            >
              Copy reply
            </button>
            <a className="btn sm wa" href={whatsappUrl(last.reply)} target="_blank" rel="noopener noreferrer">
              Open in WhatsApp
            </a>
          </div>
        </div>
      )}
    </section>
  );
}

export function ExportPanel({ brief }: { brief: Brief }) {
  const toast = useToast();
  const [view, setView] = useState<'understood' | 'handoff' | null>(null);
  const understood = understoodMessage(brief);
  const handoff = buildHandoff(brief);
  return (
    <section className="card section" id="share">
      <div className="section-head">
        <h2>Send and hand off</h2>
        <span className="hint">Ready-made texts built from this brief.</span>
      </div>
      <div className="row">
        <button className="btn" onClick={() => setView('understood')}>
          “Here is what I understood” message
        </button>
        <button className="btn" onClick={() => setView('handoff')}>
          Build handoff (for builders or AI coding tools)
        </button>
      </div>
      {view && (
        <Modal title={view === 'understood' ? 'Confirm with the client' : 'Build handoff'} onClose={() => setView(null)} wide={view === 'handoff'}>
          {view === 'understood' ? (
            <>
              <pre className="code" style={{ whiteSpace: 'pre-wrap' }}>
                {understood}
              </pre>
              <div className="row mt">
                <button className="btn" onClick={async () => toast((await copyText(understood)) ? 'Copied.' : 'Copy failed.')}>
                  Copy
                </button>
                <a className="btn wa" href={whatsappUrl(understood)} target="_blank" rel="noopener noreferrer">
                  Open in WhatsApp
                </a>
              </div>
            </>
          ) : (
            <>
              <Markdown text={handoff} />
              <div className="row mt">
                <button className="btn" onClick={async () => toast((await copyText(handoff)) ? 'Copied.' : 'Copy failed.')}>
                  Copy Markdown
                </button>
                <button className="btn" onClick={() => download(`${slugify(brief.title)}-handoff.md`, handoff)}>
                  Download .md
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
    </section>
  );
}

export function TracePanel({ brief }: { brief: Brief }) {
  const [all, setAll] = useState(false);
  const list = all ? brief.trace : brief.trace.slice(-8);
  return (
    <details className="card mt disclosure" id="trace">
      <summary>
        How this was worked out<span className="hint">{brief.trace.length} steps</span>
      </summary>
      <ol className="trace">
        {list.map((t, k) => (
          <li key={k} className={t.level}>
            <span className="time">{new Date(t.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            <span className="tstep">{t.step}</span>
            <span>{t.text}</span>
          </li>
        ))}
      </ol>
      {brief.trace.length > 8 && (
        <button className="btn sm ghost mt" onClick={() => setAll(!all)}>
          {all ? 'Show latest only' : `Show all ${brief.trace.length}`}
        </button>
      )}
    </details>
  );
}

/** What the brief covers today, shown beside a later change request. */
export function AgreedScope({ brief }: { brief: Brief }) {
  const confirmed = brief.items.filter((i) => i.status === 'confirmed' || i.status === 'assumption');
  const agreed = brief.readiness.label === 'AGREED';
  return (
    <section className="card">
      <div className="section-head">
        <h2>{agreed ? 'Agreed scope' : 'Confirmed so far'}</h2>
        <span className={`tag ${agreed ? 'confirmed' : 'unclear'}`}>{agreed ? 'Agreed' : 'Draft'}</span>
      </div>
      {!agreed && <p className="small muted">This brief is still a draft, so changes are checked against what is confirmed so far — not a signed agreement.</p>}
      <ul className="items">
        {confirmed.length === 0 && <li className="muted small">Nothing confirmed yet.</li>}
        {confirmed.map((i) => (
          <li className="item" key={i.id} style={{ gridTemplateColumns: '1fr' }}>
            <div className="label">{i.label}</div>
          </li>
        ))}
      </ul>
      {brief.scopeFence.length > 0 && (
        <details className="mt disclosure">
          <summary>Not included unless agreed ({brief.scopeFence.length})</summary>
          <ul className="small">
            {brief.scopeFence.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

export function DocumentModal({ brief, update, onClose }: { brief: Brief; update: Update; onClose: () => void }) {
  const toast = useToast();
  const generated = toMarkdown({ ...brief, documentOverride: null });
  const [text, setText] = useState(brief.documentOverride ?? generated);
  const [mode, setMode] = useState<'edit' | 'preview'>('preview');
  const dirty = text !== (brief.documentOverride ?? generated);
  return (
    <Modal title="Brief document" onClose={onClose} wide>
      <div className="row">
        <button className={`chip ${mode === 'preview' ? 'on' : ''}`} onClick={() => setMode('preview')}>
          Preview
        </button>
        <button className={`chip ${mode === 'edit' ? 'on' : ''}`} onClick={() => setMode('edit')}>
          Edit text
        </button>
        <span className="grow" />
        {brief.documentOverride !== null && <span className="tag assumption">Hand-edited</span>}
      </div>
      <div className="mt">{mode === 'edit' ? <textarea className="textarea" rows={22} value={text} onChange={(e) => setText(e.target.value)} aria-label="Brief document (Markdown)" style={{ fontFamily: 'var(--mono)', fontSize: '0.85rem' }} /> : <Markdown text={text} />}</div>
      <div className="row mt">
        <button className="btn" onClick={async () => toast((await copyText(text)) ? 'Brief copied.' : 'Copy failed.')}>
          Copy
        </button>
        <button className="btn" onClick={() => download(`${slugify(brief.title)}-brief.md`, text)}>
          Download .md
        </button>
        {dirty && (
          <button
            className="btn primary"
            onClick={() => {
              update(setMeta(brief, { documentOverride: text }));
              toast('Saved. Copy and export now use your edited text.');
            }}
          >
            Save my edits
          </button>
        )}
        {brief.documentOverride !== null && (
          <button
            className="btn ghost danger"
            onClick={() => {
              update(setMeta(brief, { documentOverride: null }));
              setText(generated);
              toast('Back to the generated brief.');
            }}
          >
            Reset to generated
          </button>
        )}
      </div>
      <p className="tiny muted mt">While the document is hand-edited, changes in the review are not copied into it until you reset.</p>
    </Modal>
  );
}
