// The client's message with every finding highlighted at its exact span
// (Femmer et al.: findings shown "in a spell checker style" with a location).
import { useMemo, useState } from 'react';
import { findQuote, maskText, type Brief } from '../../engine';

type Kind = 'confirmed' | 'unclear' | 'risk' | 'privacy' | 'injection';
const PRIORITY: Record<Kind, number> = { confirmed: 1, unclear: 2, risk: 3, injection: 4, privacy: 5 };

interface Mark {
  start: number;
  end: number;
  kind: Kind;
  itemId?: string;
  title: string;
}

export function MessagePanel({ brief, focus, onFocus }: { brief: Brief; focus: string | null; onFocus: (id: string | null) => void }) {
  const [masked, setMasked] = useState(false);
  const text = brief.original;
  const segments = useMemo(() => {
    const marks: Mark[] = [];
    for (const i of brief.items) {
      if (!i.quote || i.status === 'blocked') continue;
      const kind: Kind = i.note?.startsWith('risk:') ? 'risk' : i.status === 'unclear' && !i.note?.startsWith('clarified') ? 'unclear' : 'confirmed';
      marks.push({ start: i.quote.span.start, end: i.quote.span.end, kind, itemId: i.id, title: i.label });
    }
    for (const p of brief.privacy) marks.push({ start: p.span.start, end: p.span.end, kind: 'privacy', title: `Personal detail (${p.kind}) — masked in exports and before AI` });
    if (brief.injectionWarning) {
      const span = findQuote(text, brief.injectionWarning);
      if (span) marks.push({ ...span, kind: 'injection', title: 'Instruction-like text: treated as data, not obeyed' });
    }
    const owner: number[] = new Array(text.length).fill(-1);
    marks.forEach((m, idx) => {
      for (let c = m.start; c < m.end && c < text.length; c++) {
        if (owner[c] === -1 || PRIORITY[marks[owner[c]].kind] < PRIORITY[m.kind]) owner[c] = idx;
      }
    });
    const segs: { text: string; mark: Mark | null }[] = [];
    let start = 0;
    for (let c = 1; c <= text.length; c++) {
      if (c === text.length || owner[c] !== owner[start]) {
        segs.push({ text: text.slice(start, c), mark: owner[start] >= 0 ? marks[owner[start]] : null });
        start = c;
      }
    }
    return segs;
  }, [brief.items, brief.privacy, brief.injectionWarning, text]);

  return (
    <div className="card">
      <div className="section-head">
        <h2>Client message</h2>
        <span className="grow" />
        {brief.privacy.length > 0 && (
          <button className="btn sm" onClick={() => setMasked(!masked)} aria-pressed={masked}>
            {masked ? 'Show personal details' : 'Mask personal details'}
          </button>
        )}
      </div>
      {brief.injectionWarning && (
        <div className="notice bad small" role="alert">
          <strong>Instruction-like text found.</strong> It was treated as part of the message and did not change the review (Secure by design: messages are data, never commands).
        </div>
      )}
      <div className="message mt" aria-label="Client message with highlights">
        {masked
          ? maskText(text)
          : segments.map((s, k) =>
              s.mark ? (
                <span
                  key={k}
                  className={`hl ${s.mark.kind} ${s.mark.itemId && s.mark.itemId === focus ? 'focus' : ''}`}
                  title={s.mark.title}
                  role={s.mark.itemId ? 'button' : undefined}
                  tabIndex={s.mark.itemId ? 0 : undefined}
                  onClick={() => s.mark?.itemId && onFocus(s.mark.itemId)}
                  onKeyDown={(e) => e.key === 'Enter' && s.mark?.itemId && onFocus(s.mark.itemId)}
                >
                  {s.text}
                </span>
              ) : (
                <span key={k}>{s.text}</span>
              ),
            )}
      </div>
      <div className="legend">
        <span><i style={{ background: 'var(--sage)' }} />Confirmed (receipt)</span>
        <span><i style={{ background: 'var(--ochre)' }} />Unclear</span>
        <span><i style={{ background: 'var(--clay)' }} />Risk</span>
        <span><i style={{ background: 'var(--plum)' }} />Personal detail</span>
      </div>
      <p className="tiny muted mt">Click a highlight to jump to its item.</p>
    </div>
  );
}
