// Unclear / Missing / Confirmed / Blocked lists, all editable (FR-4 … FR-6, FR-22).
// Open decisions come first; every requirement keeps its receipt beside it.
import { useEffect, useRef, useState } from 'react';
import { addItem, applyAnswers, editItem, removeItem, template, type Brief, type BriefItem, type Status } from '../../engine';
import { StatusTag, useToast } from '../util';
import { MediaReceipt } from './MediaReceipt';

type Update = (b: Brief) => void;

function sourceText(i: BriefItem): string {
  if (i.source === 'client-answer') return `client's answer · round ${i.answerRef?.round ?? ''}`;
  if (i.source === 'ai') return 'AI, passed Quote Lock';
  if (i.memory) return `remembered: ${i.memory.receipt}`;
  if (i.source === 'you') return 'added by you';
  return 'client message';
}

/** Highlight the quote in the message panel and bring it into view. */
function showSource(id: string, onFocus: (id: string | null) => void) {
  onFocus(id);
  window.setTimeout(() => {
    const el = document.querySelector('.hl.focus');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 30);
}

function ItemRow({ brief, item, focus, section, update, onFocus }: { brief: Brief; item: BriefItem; focus: boolean; section: Status; update: Update; onFocus: (id: string | null) => void }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(item.label);
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (focus) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [focus]);
  const isRisk = item.note?.startsWith('risk:');
  const clarified = item.note?.startsWith('clarified:');

  function save(patch: { label?: string; status?: Status }) {
    const { brief: next, warning } = editItem(brief, item.id, patch);
    update(next);
    if (warning) toast(warning);
    setEditing(false);
  }

  // The section title already names the status; only show a tag when it differs.
  const tag = clarified ? (
    <span className="tag confirmed">✓ Clarified</span>
  ) : isRisk ? (
    <StatusTag status="risk" />
  ) : item.status !== section ? (
    <StatusTag status={item.status} />
  ) : null;

  return (
    <li ref={ref} className={`item ${focus ? 'focus' : ''}`} onMouseEnter={() => item.quote && onFocus(item.id)}>
      <div>
        {editing ? (
          <form
            className="inline-edit"
            onSubmit={(e) => {
              e.preventDefault();
              save({ label });
            }}
          >
            <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} autoFocus maxLength={200} aria-label="Item text" />
            <button className="btn sm primary">Save</button>
            <button type="button" className="btn sm" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </form>
        ) : (
          <div className="label">
            {item.label} {tag}
          </div>
        )}
        {item.quote ? (
          <span className="receipt-note">
            <q>{item.quote.text}</q> <span className="src">· {sourceText(item)}</span> <MediaReceipt brief={brief} span={item.quote.span} />
          </span>
        ) : (
          <span className="receipt-note">
            <span className="src">{sourceText(item)}</span>
          </span>
        )}
        {item.status === 'unclear' && item.readings && item.readings.length > 0 && !clarified && (
          <div className="could">{isRisk ? `Risk: ${item.note!.slice(5)} Safer: ${item.readings[0]}` : `Could mean: ${item.readings.join(' · ')}`}</div>
        )}
        {clarified && <div className="could">Clarified by the answer: {item.note!.slice(10)}</div>}
        {item.status === 'blocked' && <div className="could">{item.note}</div>}
      </div>
      <div className="actions quiet">
        {item.quote && item.status !== 'blocked' && (
          <button className="btn sm ghost" onClick={() => showSource(item.id, onFocus)}>
            View in message
          </button>
        )}
        {item.status === 'unclear' && !clarified && (
          <button className="btn sm" title="The wording is clear enough for this project" onClick={() => save({ status: 'confirmed' })}>
            It's clear
          </button>
        )}
        {item.status === 'assumption' && (
          <button className="btn sm" onClick={() => save({ status: 'confirmed' })}>
            Confirmed
          </button>
        )}
        {item.status !== 'blocked' && (
          <button className="btn sm ghost" onClick={() => setEditing(true)}>
            Edit
          </button>
        )}
        <button className="btn sm ghost danger" aria-label={`Remove ${item.label}`} onClick={() => update(removeItem(brief, item.id))}>
          Remove
        </button>
      </div>
    </li>
  );
}

function jump(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
}

export function ReviewSections({ brief, update, focus, onFocus }: { brief: Brief; update: Update; focus: string | null; onFocus: (id: string | null) => void }) {
  const tpl = template(brief.projectType);
  const live = brief.items.filter((i) => i.status !== 'blocked');
  const confirmed = live.filter((i) => i.status === 'confirmed' || i.status === 'assumption');
  const unclear = live.filter((i) => i.status === 'unclear');
  const openUnclear = unclear.filter((i) => !i.note?.startsWith('clarified'));
  const blocked = brief.items.filter((i) => i.status === 'blocked');
  const missing = brief.slots.filter((s) => s.status === 'missing');
  const [adding, setAdding] = useState(false);
  const [newSlot, setNewSlot] = useState(tpl.slots.find((s) => s.kind === 'deliverable')?.id ?? tpl.slots[0].id);
  const [newLabel, setNewLabel] = useState('');
  const [answering, setAnswering] = useState<string | null>(null);

  const row = (section: Status) => (i: BriefItem) => <ItemRow key={i.id} brief={brief} item={i} section={section} focus={focus === i.id} update={update} onFocus={onFocus} />;

  function answerMyself(slotId: string, value: string) {
    const q = brief.questions.find((x) => x.slot === slotId && (x.status === 'proposed' || x.status === 'approved' || x.status === 'sent'));
    if (!q) return;
    update(applyAnswers(brief, [{ questionId: q.id, value }], 'you'));
    setAnswering(null);
  }

  // Not shown once it was asked for after all (an approved change order, or added by hand).
  const ruledOut = (brief.notWanted ?? []).filter((n) => !live.some((i) => i.key === n.key));

  return (
    <>
      {ruledOut.length > 0 && (
        <div className="notice info ruled-out">
          <strong>The client does not want:</strong>
          <ul>
            {ruledOut.map((n) => (
              <li key={n.key}>
                {n.label}{' '}
                <span className="receipt-note">
                  <q>{n.quote.text}</q> <MediaReceipt brief={brief} span={n.quote.span} />
                </span>
              </li>
            ))}
          </ul>
          <span className="small muted">Kept out of the work and listed as not included. Add it yourself if that is wrong.</span>
        </div>
      )}
      <nav className="jump" aria-label="Jump to">
        <button className="chip" onClick={() => jump('unclear')}>
          Unclear <span className="count">{openUnclear.length}</span>
        </button>
        <button className="chip" onClick={() => jump('missing')}>
          Missing <span className="count">{missing.length}</span>
        </button>
        <button className="chip" onClick={() => jump('confirmed')}>
          Confirmed <span className="count">{confirmed.length}</span>
        </button>
        {blocked.length > 0 && (
          <button className="chip" onClick={() => jump('blocked')}>
            Blocked <span className="count">{blocked.length}</span>
          </button>
        )}
      </nav>

      <section className="card section" id="unclear">
        <div className="section-head">
          <StatusTag status="unclear" />
          <h2>
            Unclear wording
            <span className="count">{openUnclear.length}</span>
          </h2>
          <span className="hint">
            The client said it, but it can be read more than one way.
            {unclear.length > openUnclear.length ? ` ${unclear.length - openUnclear.length} already clarified.` : ''}
          </span>
        </div>
        <ul className="items">{unclear.length ? unclear.map(row('unclear')) : <li className="muted small">Nothing unclear.</li>}</ul>
      </section>

      <section className="card section" id="missing">
        <div className="section-head">
          <StatusTag status="missing" />
          <h2>
            Missing decisions
            <span className="count">{missing.length}</span>
          </h2>
          <span className="hint">Needed for a {tpl.noun}, never mentioned. Ask, or settle it yourself.</span>
        </div>
        <ul className="items">
          {missing.length === 0 && <li className="muted small">No missing decisions.</li>}
          {missing.map((s) => {
            const slot = tpl.slots.find((x) => x.id === s.id)!;
            const q = brief.questions.find((x) => x.slot === s.id && x.status !== 'answered' && x.status !== 'skipped');
            return (
              <li className="item" key={s.id}>
                <div>
                  <div className="label">
                    {s.label}
                    {s.impacts.includes('price') && <span className="tag price">Affects price</span>}
                  </div>
                  <div className="why">{slot.why}</div>
                  {answering === s.id && q && (
                    <div className="row mt">
                      <span className="small muted">Client already told you?</span>
                      {q.options.map((o) => (
                        <button key={o} className="chip" onClick={() => answerMyself(s.id, o)}>
                          {o}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="actions">
                  {q && (
                    <button className="btn sm" onClick={() => setAnswering(answering === s.id ? null : s.id)}>
                      {answering === s.id ? 'Cancel' : 'Record answer'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card section" id="confirmed">
        <div className="section-head">
          <StatusTag status="confirmed" />
          <h2>
            Confirmed requirements
            <span className="count">{confirmed.length}</span>
          </h2>
          <span className="hint">The client said it, answered it, or you confirmed it.</span>
          <span className="grow" />
          <button className="btn sm" onClick={() => setAdding(!adding)}>
            + Add item
          </button>
        </div>
        {adding && (
          <form
            className="row mt"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newLabel.trim()) return;
              update(addItem(brief, newSlot, newLabel.trim(), 'assumption'));
              setNewLabel('');
              setAdding(false);
            }}
          >
            <select className="select" value={newSlot} onChange={(e) => setNewSlot(e.target.value)} aria-label="Decision">
              {tpl.slots.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <input className="input grow" style={{ width: 'auto' }} placeholder="e.g. Delivery only within 5 km" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} maxLength={200} autoFocus />
            <button className="btn primary sm">Add as assumption</button>
            <span className="tiny muted">Your additions stay "Assumption" until the client confirms.</span>
          </form>
        )}
        <ul className="items">{confirmed.length ? confirmed.map(row('confirmed')) : <li className="muted small">Nothing confirmed yet.</li>}</ul>
      </section>

      {blocked.length > 0 && (
        <section className="card section" id="blocked">
          <div className="section-head">
            <StatusTag status="blocked" />
            <h2>
              Blocked by Quote Lock
              <span className="count">{blocked.length}</span>
            </h2>
            <span className="hint">Proposed by the AI but not backed by the client's words. Not part of the brief.</span>
          </div>
          <ul className="items">{blocked.map(row('blocked'))}</ul>
        </section>
      )}
    </>
  );
}
