// Freelancer opens the client's signature or change request (docs/SIGNOFF.md): check, then record.
import { useEffect, useState } from 'react';
import { applySignReply, checkSignReply, decodePayload, LinkError, validateSignReply, type Brief, type SignCheck, type SignReply } from '../../engine';
import { store } from '../../storage/store';
import { go } from '../router';
import { useToast } from '../util';

export function SignReplyPage({ payload }: { payload: string }) {
  const toast = useToast();
  const [reply, setReply] = useState<SignReply | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [check, setCheck] = useState<SignCheck | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    decodePayload(payload)
      .then((raw) => {
        const r = validateSignReply(raw);
        setReply(r);
        const b = store.get(r.b);
        if (!b) {
          setError('The brief for this reply is not in this browser. Open it on the device where you created the brief.');
          return;
        }
        setBrief(b);
        setCheck(checkSignReply(b, r));
      })
      .catch((e) => setError(e instanceof LinkError ? e.message : 'This link could not be opened.'));
  }, [payload]);

  if (error) {
    return (
      <div className="card">
        <h2>Can't record this reply</h2>
        <p>{error}</p>
        <a className="btn" href="#/briefs">
          Go to your briefs
        </a>
      </div>
    );
  }
  if (!reply || !brief || !check) return <p className="muted">Opening the reply…</p>;
  const a = brief.agreements?.find((x) => x.n === reply.a);
  const co = a?.changeOrderId ? brief.changeOrders?.find((c) => c.id === a.changeOrderId) : undefined;
  const isDelivery = a?.kind === 'delivery';
  const what = co ? `change order ${co.n}` : isDelivery ? 'the delivery' : `agreement ${reply.a}`;
  const did = co ? 'approved' : isDelivery ? 'accepted' : 'signed';

  return (
    <div className="card" style={{ maxWidth: 760, margin: '0 auto' }}>
      <h2>
        {reply.d === 'approve' ? `${reply.name} ${did} ${what}` : `${reply.name} asked for changes to ${what}`} · “{brief.title}”
      </h2>
      <p className="small muted">{new Date(reply.at).toLocaleString()}</p>
      {reply.note && <div className="notice">“{reply.note}”</div>}
      {!check.ok ? (
        <>
          <div className="notice bad">{check.reason}</div>
          <a className="btn mt" href={`#/b/${brief.id}`}>
            Open the brief
          </a>
        </>
      ) : (
        <>
          <p className="small">
            Fingerprint <code>{reply.h.slice(0, 12)}</code> matches the text you sent.
          </p>
          <div className="row mt">
            <button
              className="btn primary big"
              onClick={() => {
                store.save(applySignReply(brief, reply));
                toast(reply.d === 'approve' ? `Recorded: ${what} ${did} by ${reply.name}.` : 'Change request recorded.');
                go(`/b/${brief.id}`);
              }}
            >
              {reply.d === 'approve' ? (co ? 'Record approval' : isDelivery ? 'Record acceptance' : 'Record signature') : 'Record change request'}
            </button>
            <a className="btn" href={`#/b/${brief.id}`}>
              Not now
            </a>
          </div>
          <p className="tiny muted mt">Checked: same brief, this agreement, matching one-time code and fingerprint, not expired, not withdrawn.</p>
        </>
      )}
    </div>
  );
}
