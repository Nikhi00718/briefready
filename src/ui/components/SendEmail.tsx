// "Send by email" from the freelancer's Gmail (docs/SENDING.md). Every send is approved with this
// device's passkey over the exact recipient, subject and text; an edit after approval needs a new one.
import { useState } from 'react';
import type { Brief } from '../../engine';
import { isEmail, recordEmail, sendApproved, type Email } from '../../engine/mail';
import { approveEmail, connectGmail, createPasskey, gmailToken, loadPasskey } from '../gmail';
import { Modal, useToast } from '../util';

export interface Props {
  brief: Brief;
  subject: string;
  body: string;
  /** What the email is for, kept with the record ("questions round 2", "reminder"…). */
  kind: string;
  onSent: (b: Brief) => void;
  label?: string;
  className?: string;
}

export function SendEmail({ brief, subject: s0, body: b0, kind, onSent, onClose }: Props & { onClose: () => void }) {
  const toast = useToast();
  const [to, setTo] = useState(brief.clientEmail ?? '');
  const [subject, setSubject] = useState(s0);
  const [body, setBody] = useState(b0);
  const [token, setToken] = useState(gmailToken());
  const [key, setKey] = useState(loadPasskey());
  const [busy, setBusy] = useState<string | null>(null);
  const sentBefore = (brief.emails ?? []).filter((e) => e.kind === kind).length;

  async function send() {
    const email: Email = { to: to.trim(), subject: subject.trim(), body };
    if (!isEmail(email.to)) {
      toast('Enter the client’s email address.');
      return;
    }
    const t = gmailToken();
    if (!t || !key) {
      setToken(t);
      return;
    }
    try {
      setBusy('Approve with your passkey…');
      const approval = await approveEmail(email, key);
      setBusy('Sending…');
      const { fingerprint } = await sendApproved(email, approval, key, location.origin, t);
      onSent(recordEmail(brief, { at: new Date().toISOString(), to: email.to, subject: email.subject, fingerprint, kind }));
      toast(`Sent to ${email.to} from your Gmail.`);
      onClose();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'The email was not sent.';
      if (/expired/i.test(msg)) setToken(null);
      toast(e instanceof DOMException && e.name === 'NotAllowedError' ? 'Not approved, so nothing was sent.' : msg);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal title="Send by email" onClose={onClose}>
      <ol className="send-steps small">
        <li className={token ? 'done' : ''}>
          {token ? (
            'Gmail is connected (send only, for this hour).'
          ) : (
            <>
              Connect your Gmail. BriefReady can only send, never read your mail.{' '}
              <button className="btn sm" onClick={() => connectGmail().catch((e) => toast(e.message))}>
                Connect Gmail
              </button>
              <div className="tiny muted">You will come back to this page; open “Send by email” again.</div>
            </>
          )}
        </li>
        <li className={key ? 'done' : ''}>
          {key ? (
            'Your passkey on this device approves each email.'
          ) : (
            <>
              Set up a passkey (fingerprint, face or PIN) to approve each email.{' '}
              <button
                className="btn sm"
                onClick={async () => {
                  try {
                    setKey(await createPasskey(brief.freelancerName));
                    toast('Passkey ready.');
                  } catch {
                    toast('No passkey was created.');
                  }
                }}
              >
                Set up passkey
              </button>
            </>
          )}
        </li>
      </ol>
      <label className="field">
        To
        <input className="input" type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="client@example.com" maxLength={254} autoFocus />
      </label>
      <label className="field">
        Subject
        <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
      </label>
      <label className="field">
        Message
        <textarea className="textarea" rows={8} value={body} onChange={(e) => setBody(e.target.value)} maxLength={20000} />
      </label>
      {sentBefore > 0 && <p className="tiny muted">Already emailed {sentBefore} time{sentBefore === 1 ? '' : 's'} for this.</p>}
      <div className="row mt" style={{ gap: '0.5rem', alignItems: 'center' }}>
        <button className="btn primary" disabled={!token || !key || Boolean(busy)} onClick={send}>
          {busy ?? 'Approve with passkey and send'}
        </button>
        <span className="tiny muted">Your passkey signs this exact email. If you change a word, it asks again.</span>
      </div>
    </Modal>
  );
}
