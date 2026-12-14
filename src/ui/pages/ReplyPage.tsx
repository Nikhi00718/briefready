// Freelancer opens the client's reply link (FR-18, FR-21): preview, then apply.
import { useEffect, useState } from 'react';
import { applyReply, checkReply, decodePayload, LinkError, validateReplyPayload, type Brief, type ReplyCheck, type ReplyPayload } from '../../engine';
import { store } from '../../storage/store';
import { go } from '../router';
import { recordChange, useToast } from '../util';

export function ReplyPage({ payload }: { payload: string }) {
  const toast = useToast();
  const [reply, setReply] = useState<ReplyPayload | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [check, setCheck] = useState<ReplyCheck | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    decodePayload(payload)
      .then((raw) => {
        const r = validateReplyPayload(raw);
        setReply(r);
        const b = store.get(r.b);
        if (!b) {
          setError('The brief for this reply is not in this browser. Open the reply on the device where you created the brief.');
          return;
        }
        setBrief(b);
        setCheck(checkReply(b, r));
      })
      .catch((e) => setError(e instanceof LinkError ? e.message : 'This reply link could not be opened.'));
  }, [payload]);

  if (error) {
    return (
      <div className="card">
        <h2>Can't apply this reply</h2>
        <p>{error}</p>
        <a className="btn" href="#/briefs">
          Go to your briefs
        </a>
      </div>
    );
  }
  if (!reply || !brief || !check) return <p className="muted">Opening the reply…</p>;

  return (
    <div className="card" style={{ maxWidth: 760, margin: '0 auto' }}>
      <h2>Client's answers for “{brief.title}”</h2>
      <p className="small muted">Round {reply.r} · received {new Date(reply.at).toLocaleString()}</p>
      {!check.ok ? (
        <>
          <div className="notice bad">{check.reason}</div>
          <a className="btn mt" href={`#/b/${brief.id}`}>
            Open the brief
          </a>
        </>
      ) : (
        <>
          <ul className="items">
            {check.matched.map((m) => (
              <li className="item" key={m.question.id} style={{ gridTemplateColumns: '1fr' }}>
                <div>
                  <div className="receipt">{m.question.text}</div>
                  <div className="label">→ {m.value}</div>
                </div>
              </li>
            ))}
          </ul>
          <div className="row mt">
            <button
              className="btn primary big"
              onClick={() => {
                const next = applyReply(brief, reply);
                recordChange(brief.id, check.matched.length, brief.readiness, next.readiness);
                store.save(next);
                toast(`Applied ${check.matched.length} answer(s).`);
                go(`/b/${brief.id}`);
              }}
            >
              Apply to the brief
            </button>
            <a className="btn" href={`#/b/${brief.id}`}>
              Not now
            </a>
          </div>
          <p className="tiny muted mt">Checked: same brief, live round {reply.r}, matching one-time code, not expired.</p>
        </>
      )}
    </div>
  );
}
