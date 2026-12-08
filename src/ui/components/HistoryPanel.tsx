// Version history of a brief (docs/HISTORY.md): every saved version of the agreement text, which one
// the client signed, and a line diff between any two.
import { useMemo, useState } from 'react';
import { diffLines, versionStatus, type Brief, type BriefVersion, type DiffLine } from '../../engine';

type Shown = DiffLine | { op: 'skip'; count: number };
const CONTEXT = 2;

/** Changed lines with two lines of context; longer unchanged runs fold into one "… n unchanged lines". */
function hunks(diff: DiffLine[], full: boolean): Shown[] {
  if (full) return diff;
  const keep = diff.map(() => false);
  diff.forEach((d, i) => {
    if (d.op !== 'same') for (let k = Math.max(0, i - CONTEXT); k <= Math.min(diff.length - 1, i + CONTEXT); k++) keep[k] = true;
  });
  const out: Shown[] = [];
  let skipped = 0;
  diff.forEach((d, i) => {
    if (keep[i]) {
      if (skipped) out.push({ op: 'skip', count: skipped });
      skipped = 0;
      out.push(d);
    } else skipped++;
  });
  if (skipped) out.push({ op: 'skip', count: skipped });
  return out;
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function HistoryPanel({ brief, versions }: { brief: Brief; versions: BriefVersion[] }) {
  const latest = versions[versions.length - 1];
  const signed = useMemo(() => [...versions].reverse().find((v) => versionStatus(brief, v).signedBy), [brief, versions]);
  const [to, setTo] = useState<number | null>(null);
  const [from, setFrom] = useState<number | null>(null);
  const [full, setFull] = useState(false);
  const toV = versions.find((v) => v.n === to) ?? latest;
  // By default a version is compared with the one before it.
  const fromV = versions.find((v) => v.n === from) ?? versions[versions.indexOf(toV!) - 1] ?? toV;
  const diff = useMemo(() => (fromV && toV ? diffLines(fromV.text, toV.text) : []), [fromV, toV]);
  const added = diff.filter((d) => d.op === 'add' && d.text.trim()).length;
  const removed = diff.filter((d) => d.op === 'del' && d.text.trim()).length;

  if (!versions.length) {
    return (
      <section className="card section">
        <h2>Version history</h2>
        <p className="small muted">Versions appear here as you edit the brief.</p>
      </section>
    );
  }

  const options = [...versions].reverse();
  return (
    <div className="history">
      <section className="card section">
        <div className="section-head">
          <h2>Version history</h2>
          <span className="hint">The agreement text at each saved change. Kept in this browser; the newest {versions.length} versions.</span>
        </div>
        <ol className="versions">
          {options.map((v) => {
            const st = versionStatus(brief, v);
            const active = v.n === toV?.n || v.n === fromV?.n;
            return (
              <li key={v.n} className={active ? 'active' : ''}>
                <button className="linklike" onClick={() => (setTo(v.n), setFrom(null))} title="Show what changed in this version">
                  <strong>Version {v.n}</strong> <span className="muted small">· {when(v.at)}</span>
                </button>
                {st.signedBy && <span className="tag confirmed">Signed by {st.signedBy}</span>}
                {st.sent && <span className="tag blue">Sent for sign-off</span>}
                {v === latest && <span className="tag neutral">Now</span>}
                <div className="small muted">{v.cause}</div>
              </li>
            );
          })}
        </ol>
      </section>
      <section className="card section">
        <div className="section-head">
          <h2>What changed</h2>
          <span className="hint">
            +{added} line{added === 1 ? '' : 's'} · −{removed} line{removed === 1 ? '' : 's'}
          </span>
        </div>
        <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
          <label className="small">
            From{' '}
            <select className="select" value={fromV?.n} onChange={(e) => setFrom(Number(e.target.value))} aria-label="Compare from version">
              {options.map((v) => (
                <option key={v.n} value={v.n}>
                  Version {v.n}
                  {versionStatus(brief, v).signedBy ? ' (signed)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="small">
            to{' '}
            <select className="select" value={toV?.n} onChange={(e) => setTo(Number(e.target.value))} aria-label="Compare to version">
              {options.map((v) => (
                <option key={v.n} value={v.n}>
                  Version {v.n}
                  {v === latest ? ' (now)' : ''}
                </option>
              ))}
            </select>
          </label>
          {signed && signed.n !== fromV?.n && (
            <button className="btn sm ghost" onClick={() => (setFrom(signed.n), setTo(latest.n))}>
              Compare with the signed version
            </button>
          )}
        </div>
        {fromV?.n === toV?.n ? (
          <p className="small muted mt">Pick two different versions to compare.</p>
        ) : !added && !removed ? (
          <p className="small muted mt">No differences in the agreement text.</p>
        ) : (
          <pre className="agreement diff mt" aria-label={`Changes from version ${fromV?.n} to version ${toV?.n}`}>
            {hunks(diff, full).map((d, i) =>
              d.op === 'skip' ? (
                <button key={i} className="linklike skip" onClick={() => setFull(true)}>
                  … {d.count} unchanged line{d.count === 1 ? '' : 's'} (show all)
                </button>
              ) : (
                <div key={i} className={d.op}>
                  <span className="sign" aria-hidden="true">
                    {d.op === 'add' ? '+' : d.op === 'del' ? '−' : ' '}
                  </span>
                  {d.op === 'add' ? <span className="sr-only">Added: </span> : d.op === 'del' ? <span className="sr-only">Removed: </span> : null}
                  {d.text || ' '}
                </div>
              ),
            )}
          </pre>
        )}
      </section>
    </div>
  );
}
