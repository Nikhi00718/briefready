// Client-facing sign page (docs/SIGNOFF.md). No login, no tracking. The agreement text comes from
// the link; it is checked against its fingerprint before it can be signed. The decision goes back
// as a reply link the client sends.
import { useEffect, useState } from 'react';
import { decodePayload, encodePayload, isExpired, LinkError, linkFor, signReply, validateSignRequest, type SignRequest } from '../../engine';
import { baseUrl } from '../router';
import { copyText, useToast, whatsappUrl } from '../util';

const fp = (h: string) => h.slice(0, 12).replace(/(.{4})/g, '$1 ').trim();

export function SignPage({ payload }: { payload: string }) {
  const toast = useToast();
  const [req, setReq] = useState<SignRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [agree, setAgree] = useState(false);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [done, setDone] = useState<{ message: string; approved: boolean } | null>(null);

  useEffect(() => {
    decodePayload(payload)
      .then((raw) => {
        const r = validateSignRequest(raw);
        if (isExpired(r)) setError('This link has expired. Please ask for a new one.');
        setReq(r);
        setName(r.c ?? '');
      })
      .catch((e) => setError(e instanceof LinkError ? e.message : 'This link could not be opened.'));
  }, [payload]);

  if (error && !req) {
    return (
      <div className="client card">
        <h1>This link can't be opened</h1>
        <p>{error}</p>
      </div>
    );
  }
  if (!req) return <div className="client muted">Opening…</div>;

  const what = req.k === 'change' ? 'change order' : req.k === 'delivery' ? 'delivery' : 'agreement';
  const verb = req.k === 'brief' ? 'Sign' : req.k === 'delivery' ? 'Accept delivery' : 'Approve';

  async function finish(decision: 'approve' | 'changes') {
    try {
      const r = signReply(req!, decision, name, note);
      const link = linkFor('k', await encodePayload(r), baseUrl());
      const message =
        decision === 'approve'
          ? `I ${req!.k === 'change' ? 'approve the change order' : req!.k === 'delivery' ? 'accept the delivery' : 'sign the agreement'} for "${req!.t}" (fingerprint ${fp(req!.h)}). — ${r.name}\n\nOpen to record it: ${link}`
          : `I'd like changes to the ${what} for "${req!.t}": ${note.trim() || '(no note)'} — ${r.name}\n\nOpen to see it: ${link}`;
      setDone({ message, approved: decision === 'approve' });
      window.scrollTo(0, 0);
    } catch (e) {
      toast(e instanceof LinkError ? e.message : 'Something went wrong.');
    }
  }

  if (done) {
    return (
      <div className="client">
        <div className="qcard">
          <h1 style={{ marginTop: 0 }}>{done.approved ? `${req.k === 'brief' ? 'Signed' : req.k === 'delivery' ? 'Accepted' : 'Approved'} — now send it back` : 'Your request is ready — send it back'}</h1>
          <p>One last step: it reaches {req.f ?? 'the sender'} only when you send this message. Nothing was saved on any server.</p>
          <div className="row mt" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
            <a className="btn primary big wa" href={whatsappUrl(done.message)} target="_blank" rel="noopener noreferrer">
              Send on WhatsApp
            </a>
            <button className="btn big" onClick={async () => toast((await copyText(done.message)) ? 'Copied. Paste it in your chat or email.' : 'Copy failed.')}>
              Copy message
            </button>
          </div>
          <button className="btn ghost mt" onClick={() => setDone(null)}>
            ← Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="client">
      <h1>{req.k === 'change' ? `Change order for ${req.t}` : req.k === 'delivery' ? `Delivery of ${req.t}` : `Agreement for ${req.t}`}</h1>
      {req.f && <p className="muted small">From {req.f}</p>}
      <p className="small">
        Please read it.{' '}
        {req.k === 'change'
          ? 'Approving adds this work and price to what you already agreed.'
          : req.k === 'delivery'
            ? 'Accepting confirms the items marked [x] were delivered as agreed; payment terms count from today.'
            : 'Signing means you agree to this exact version.'}{' '}
        You can also ask for changes.
      </p>
      {error && <div className="notice bad">{error}</div>}
      <pre className="agreement">{req.d}</pre>
      <p className="tiny muted">
        Fingerprint <code>{fp(req.h)}</code> — checked: this is exactly the text that was sent to you.
      </p>
      {!asking ? (
        <div className="qcard mt">
          <label className="field">
            Your name
            <input className="input" value={name} maxLength={80} autoComplete="name" onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="row mt small" style={{ gap: '0.5rem', alignItems: 'flex-start' }}>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>{req.k === 'delivery' ? 'I have checked this delivery list and confirm the items marked [x] were delivered.' : `I have read this ${what} and agree to this exact version.`}</span>
          </label>
          <div className="row mt" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
            <button className="btn primary big" disabled={!agree || !name.trim() || Boolean(error)} onClick={() => finish('approve')}>
              {verb} →
            </button>
            <button className="btn ghost" onClick={() => setAsking(true)}>
              Ask for changes
            </button>
          </div>
        </div>
      ) : (
        <div className="qcard mt">
          <label className="field">
            What should change?
            <textarea className="textarea" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Please make it 6 pages, and payment in 3 parts." />
          </label>
          <label className="field mt">
            Your name
            <input className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="row mt" style={{ gap: '0.5rem' }}>
            <button className="btn primary" disabled={!note.trim() || Boolean(error)} onClick={() => finish('changes')}>
              Prepare my request →
            </button>
            <button className="btn ghost" onClick={() => setAsking(false)}>
              ← Back
            </button>
          </div>
        </div>
      )}
      <p className="client-note">
        BriefReady · no account, no tracking. Your decision stays in your browser until you send it. Signing records your name and the exact text you
        approved (by its fingerprint); it is not a certified e-signature.
      </p>
    </div>
  );
}
