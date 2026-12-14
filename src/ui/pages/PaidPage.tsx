// Freelancer opens the client's "I've paid" note (docs/INVOICE.md). It is the client's word, not proof:
// check your bank or UPI app, then mark the invoice paid. Nothing changes until you do.
import { useEffect, useState } from 'react';
import { checkPaidReport, decodePayload, LinkError, markPaid, rupees, validatePaidReport, type Brief, type PaidCheck, type PaidReport } from '../../engine';
import { store } from '../../storage/store';
import { go } from '../router';
import { useToast } from '../util';

export function PaidPage({ payload }: { payload: string }) {
  const toast = useToast();
  const [note, setNote] = useState<PaidReport | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [check, setCheck] = useState<PaidCheck | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    decodePayload(payload)
      .then((raw) => {
        const r = validatePaidReport(raw);
        setNote(r);
        const b = store.get(r.b);
        if (!b) return setError('The brief for this note is not in this browser. Open it on the device where you made the invoice.');
        setBrief(b);
        setCheck(checkPaidReport(b, r));
      })
      .catch((e) => setError(e instanceof LinkError ? e.message : 'This note could not be opened.'));
  }, [payload]);

  if (error) {
    return (
      <div className="card" style={{ maxWidth: 640, margin: '0 auto' }}>
        <h2>Can't open this note</h2>
        <p>{error}</p>
        <a className="btn" href="#/briefs">
          Go to your briefs
        </a>
      </div>
    );
  }
  if (!note || !brief || !check) return <p className="muted">Opening…</p>;

  return (
    <div className="card" style={{ maxWidth: 640, margin: '0 auto' }}>
      <h2>
        The client says they paid invoice {note.no} · “{brief.title}”
      </h2>
      <p className="small muted">{new Date(note.at).toLocaleString()}</p>
      {!check.ok ? (
        <>
          <div className="notice bad">{check.reason}</div>
          <a className="btn mt" href={`#/b/${brief.id}`}>
            Open the brief
          </a>
        </>
      ) : (
        <>
          <p>
            Amount due: <strong>{rupees(check.invoice.due)}</strong>
            {note.ref ? (
              <>
                {' '}
                · UPI reference <code>{note.ref}</code>
              </>
            ) : (
              ' · no UPI reference given'
            )}
          </p>
          <div className="notice">This is the client's word, not proof. Check that the money is in your bank or UPI app first.</div>
          <div className="row mt">
            <button
              className="btn primary big"
              onClick={() => {
                store.save(markPaid(brief, check.invoice.id, { amount: check.invoice.due, ref: note.ref }));
                toast(`Invoice ${note.no} marked paid.`);
                go(`/b/${brief.id}`);
              }}
            >
              It's in my account: mark paid
            </button>
            <a className="btn" href={`#/b/${brief.id}`}>
              Not yet
            </a>
          </div>
        </>
      )}
    </div>
  );
}
