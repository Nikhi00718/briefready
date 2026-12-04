// Confirmed / Unclear / Missing / Blocked lists, all editable (FR-4 … FR-6, FR-22).
import { useEffect, useRef, useState } from 'react';
import { addItem, applyAnswers, editItem, removeItem, template, type Brief, type BriefItem, type Status } from '../../engine';
import { StatusTag, useToast } from '../util';

type Update = (b: Brief) => void;

function sourceText(i: BriefItem): string {
  if (i.source === 'client-answer') return `client's answer · round ${i.answerRef?.round ?? ''}`;
  if (i.source === 'ai') return 'AI, passed Quote Lock';
  if (i.source === 'you') return 'you';
  return 'rules';
}

function ItemRow({ brief, item, focus, update, onFocus }: { brief: Brief; item: BriefItem; focus: boolean; update: Update; onFocus: (id: string | null) => void }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(item.label);
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (focus) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focus]);
  const isRisk = item.note?.startsWith('risk:');
  const clarified = item.note?.startsWith('clarified:');

  function save(patch: { label?: string; status?: Status }) {
    const { brief: next, warning } = editItem(brief, item.id, patch);
    update(next);
    if (warning) toast(warning);
    setEditing(false);
  }

  return (
    <li ref={ref} className={`item ${focus ? 'focus' : ''}`} onMouseEnter={() => item.quote && onFocus(item.id)}>
      <div>
        {clarified ? (
          <span className="tag confirmed">✓ Clarified</span>
        ) : isRisk ? (
          <StatusTag status="risk" />
        ) : (
          <StatusTag status={item.status} />
        )}
      </div>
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
          <div className="label">{item.label}</div>
        )}
        {item.quote && (
          <div className="receipt">
            Receipt: <q>{item.quote.text}</q> <span className="src">· {sourceText(item)}</span>
          </div>
        )}
        {!item.quote && <div className="receipt"><span className="src">{sourceText(item)}</span></div>}
        {item.status === 'unclear' && item.readings && item.readings.length > 0 && !clarified && (
          <div className="could">{isRisk ? `Risk: ${item.note!.slice(5)} Safer: ${item.readings[0]}` : `Could mean: ${item.readings.join(' · ')}`}</div>
        )}
        {clarified && <div className="could">Clarified by the answer: {item.note!.slice(10)}</div>}
        {item.status === 'blocked' && <div className="could">{item.note}</div>}
      </div>
      <div className="actions">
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

  const row = (i: BriefItem) => <ItemRow key={i.id} brief={brief} item={i} focus={focus === i.id} update={update} onFocus={onFocus} />;

  function answerMyself(slotId: string, value: string) {
    const q = brief.questions.find((x) => x.slot === slotId && (x.status === 'proposed' || x.status === 'approved' || x.status === 'sent'));
    if (!q) return;
    update(applyAnswers(brief, [{ questionId: q.id, value }], 'you'));
    setAnswering(null);
  }

  return (
    <>
      <section className="card section" id="confirmed">
        <div className="section-head">
          <h2>Confirmed requirements ({confirmed.length})</h2>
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
        <ul className="items">{confirmed.length ? confirmed.map(row) : <li className="muted small">Nothing confirmed yet.</li>}</ul>
      </section>

      <section className="card section" id="unclear">
        <div className="section-head">
          <h2>
            Unclear wording ({openUnclear.length}
            {unclear.length > openUnclear.length ? `, ${unclear.length - openUnclear.length} clarified` : ''})
          </h2>
          <span className="hint">The client said it, but it can be read more than one way.</span>
        </div>
        <ul className="items">{unclear.length ? unclear.map(row) : <li className="muted small">Nothing unclear.</li>}</ul>
      </section>

      <section className="card section" id="missing">
        <div className="section-head">
          <h2>Missing decisions ({missing.length})</h2>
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
                  <StatusTag status="missing" />
                </div>
                <div>
                  <div className="label">{s.label}</div>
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
                      Record answer
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {blocked.length > 0 && (
        <section className="card section" id="blocked">
          <div className="section-head">
            <h2>Blocked by Quote Lock ({blocked.length})</h2>
            <span className="hint">Proposed by the AI but not backed by the client's words. Not part of the brief.</span>
          </div>
          <ul className="items">{blocked.map(row)}</ul>
        </section>
      )}
    </>
  );
}
