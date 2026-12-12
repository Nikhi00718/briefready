// "Send by email" (docs/SENDING.md). Every email is approved with this device's passkey over the exact
// recipient, subject and text; an edit after approval needs a new one. With Gmail switched on for the site
// it is sent from the freelancer's Gmail; otherwise it opens as a draft in their own mail app.
import { useState } from 'react';
import type { Brief } from '../../engine';
import { draftApproved, isEmail, recordEmail, sendApproved, type Email, type MailDraft } from '../../engine/mail';
import { approveEmail, connectGmail, createPasskey, gmailToken, loadPasskey } from '../gmail';
import { copyText, Modal, useToast } from '../util';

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

export function SendEmail({ brief, subject: s0, body: b0, kind, onSent, gmail, onClose }: Props & { gmail: boolean; onClose: () => void }) {
  const toast = useToast();
  const [to, setTo] = useState(brief.clientEmail ?? '');
  const [subject, setSubject] = useState(s0);
  const [body, setBody] = useState(b0);
  const [token, setToken] = useState(gmailToken());
  const [key, setKey] = useState(loadPasskey());
  const [busy, setBusy] = useState<string | null>(null);
  // Mail app: the approved draft. Any edit clears it, so only the approved text can be opened.
  const [draft, setDraft] = useState<(MailDraft & { email: Email }) | null>(null);
  const edit = (set: (v: string) => void) => (v: string) => {
    setDraft(null);
    set(v);
  };
  const sentBefore = (brief.emails ?? []).filter((e) => e.kind === kind).length;

  async function send() {
    const email: Email = { to: to.trim(), subject: subject.trim(), body };
    if (!isEmail(email.to)) {
      toast('Enter the client’s email address.');
      return;
    }
    const t = gmailToken();
    if (!key || (gmail && !t)) {
      setToken(t);
      return;
    }
    try {
      setBusy('Approve with your passkey…');
      const approval = await approveEmail(email, key);
      if (!gmail) {
        setDraft({ ...(await draftApproved(email, approval, key, location.origin)), email });
        return;
      }
      setBusy('Sending…');
      const { fingerprint } = await sendApproved(email, approval, key, location.origin, t!);
      onSent(recordEmail(brief, { at: new Date().toISOString(), to: email.to, subject: email.subject, fingerprint, kind, via: 'gmail' }));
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
        {gmail && (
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
        )}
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
        <input className="input" type="email" value={to} onChange={(e) => edit(setTo)(e.target.value)} placeholder="client@example.com" maxLength={254} autoFocus />
      </label>
      <label className="field">
        Subject
        <input className="input" value={subject} onChange={(e) => edit(setSubject)(e.target.value)} maxLength={200} />
      </label>
      <label className="field">
        Message
        <textarea className="textarea" rows={8} value={body} onChange={(e) => edit(setBody)(e.target.value)} maxLength={20000} />
      </label>
      {sentBefore > 0 && <p className="tiny muted">Already {gmail ? 'emailed' : 'approved for email'} {sentBefore} time{sentBefore === 1 ? '' : 's'} for this.</p>}
      <div className="row mt" style={{ gap: '0.5rem', alignItems: 'center' }}>
        {draft ? (
          <a
            className="btn primary"
            href={draft.href}
            onClick={() => {
              if (draft.paste) void copyText(draft.email.body).then((ok) => toast(ok ? 'Message copied. Paste it into the email, then press Send there.' : 'Copy the message from here into the email.'));
              else toast('Opened in your mail app. Press Send there.');
              onSent(recordEmail(brief, { at: new Date().toISOString(), to: draft.email.to, subject: draft.email.subject, fingerprint: draft.fingerprint, kind, via: 'mail-app' }));
            }}
          >
            {draft.paste ? 'Copy message and open mail app' : 'Open in your mail app'}
          </a>
        ) : (
          <button className="btn primary" disabled={(gmail && !token) || !key || Boolean(busy)} onClick={send}>
            {busy ?? (gmail ? 'Approve with passkey and send' : 'Approve with passkey')}
          </button>
        )}
        <span className="tiny muted">
          {draft
            ? draft.paste
              ? 'Approved. The link is too long for some mail apps, so the message is copied for you to paste.'
              : 'Approved. It opens ready to send; you press Send there.'
            : 'Your passkey signs this exact email. If you change a word, it asks again.'}
        </span>
      </div>
    </Modal>
  );
}
