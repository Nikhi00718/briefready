// Waiting-on board (docs/FOLLOWUPS.md): what each brief is waiting for from the client, and at most one
// gentle reminder per item, drafted here and sent by you. Nothing is sent by the app.
import { useState } from 'react';
import {
  currentRoundPayload,
  encodePayload,
  invoiceRequest,
  linkFor,
  nudgeMessage,
  recordNudge,
  requestFor,
  type Brief,
  type WaitItem,
} from '../../engine';
import { catalogFor, questionShare } from '../lang';
import { withRelay } from '../relay';
import { EmailButton } from './EmailButton';
import { baseUrl, go } from '../router';
import { copyText, useToast, whatsappUrl } from '../util';

const KIND_TAG: Record<WaitItem['kind'], [string, string]> = {
  answers: ['blue', 'Answers'],
  signoff: ['assumption', 'Signature'],
  change: ['unclear', 'Change order'],
  delivery: ['confirmed', 'Delivery'],
  payment: ['risk', 'Payment'],
};

const short = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** The same link the client got first, built again from the stored request. */
async function linkForItem(brief: Brief, item: WaitItem): Promise<string | null> {
  if (item.kind === 'answers') {
    const p = currentRoundPayload(brief);
    if (!p) return null;
    // The same language as the first link, so the reminder opens the same page.
    return (await questionShare(brief, p, [])).link;
  }
  if (item.kind === 'payment') {
    const inv = brief.invoices?.find((i) => i.id === item.ref.invoice);
    return inv ? linkFor('i', await encodePayload(await withRelay(invoiceRequest(brief, inv), brief.id)), baseUrl()) : null;
  }
  const req = item.ref.agreement !== undefined ? requestFor(brief, item.ref.agreement) : undefined;
  return req ? linkFor('s', await encodePayload(await withRelay(req, brief.id)), baseUrl()) : null;
}

function WaitRow({ brief, item, onUpdate, showTitle }: { brief: Brief; item: WaitItem; onUpdate: (b: Brief) => void; showTitle: boolean }) {
  const toast = useToast();
  const [draft, setDraft] = useState<string | null>(null);
  const n = item.nudge;
  const tag = KIND_TAG[item.kind];

  async function open() {
    const link = await linkForItem(brief, item);
    if (!link) {
      toast('The link for this could not be rebuilt. Open the brief and send it again.');
      return;
    }
    setDraft(nudgeMessage(brief, item, link, new Date(), await catalogFor(brief)));
  }

  const status =
    item.kind === 'payment' && item.daysLate ? (
      <span style={{ color: 'var(--red)' }}>{item.daysLate} days past due</span>
    ) : item.kind === 'payment' && item.dueAt ? (
      <>due {short(item.dueAt)}</>
    ) : (
      <>
        waiting {item.days === 0 ? 'since today' : `${item.days} day${item.days === 1 ? '' : 's'}`}
      </>
    );

  return (
    <li className="wait-row">
      <div className="wait-main">
        <span className={`tag ${tag[0]}`}>{tag[1]}</span>
        <div className="grow">
          {showTitle && (
            <button className="linklike" onClick={() => go(`/b/${brief.id}`)}>
              <strong>{brief.title || 'Untitled brief'}</strong>
            </button>
          )}
          <div className="small">
            {item.label} · <span className="muted">{status}</span>
          </div>
        </div>
        <div className="wait-action small">
          {n.state === 'ready' && !draft && (
            <button className="btn sm primary" onClick={open}>
              Draft a reminder
            </button>
          )}
          {n.state === 'wait' && <span className="muted">Reminder from {short(n.from)}</span>}
          {n.state === 'sent' && <span className="muted">Reminded {short(n.at)}</span>}
          {n.state === 'expired' && (
            <button className="btn sm ghost" onClick={() => go(`/b/${brief.id}`)}>
              Link expired: send a new one
            </button>
          )}
        </div>
      </div>
      {draft && (
        <div className="wait-draft">
          <textarea className="textarea" rows={4} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Reminder text" maxLength={1500} />
          <div className="row mt" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
            <a className="btn sm primary wa" href={whatsappUrl(draft)} target="_blank" rel="noopener noreferrer">
              Open in WhatsApp
            </a>
            <button className="btn sm" onClick={async () => toast((await copyText(draft)) ? 'Copied. Paste it in your chat or email.' : 'Copy failed.')}>
              Copy
            </button>
            <EmailButton
              brief={brief}
              subject={`Reminder: ${brief.title || 'our project'}`}
              body={draft}
              kind={`reminder: ${item.label}`}
              onSent={(b) => {
                // Opened in the mail app: not known to be sent, so "I sent it" stays for the freelancer.
                if (b.emails?.at(-1)?.via === 'mail-app') return onUpdate(b);
                onUpdate(recordNudge(b, item));
                setDraft(null);
              }}
            />
            <button
              className="btn sm ghost"
              onClick={() => {
                onUpdate(recordNudge(brief, item));
                setDraft(null);
                toast('Marked as sent. No more reminders for this one.');
              }}
            >
              I sent it
            </button>
            <button className="btn sm ghost" onClick={() => setDraft(null)}>
              Cancel
            </button>
          </div>
          <p className="tiny muted">One reminder per item{item.kind === 'payment' ? ' a week' : ''}. Nothing is sent until you send it yourself.</p>
        </div>
      )}
    </li>
  );
}

export function WaitingBoard({
  items,
  briefs,
  onUpdate,
  title = 'Waiting on clients',
  showTitles = true,
}: {
  items: WaitItem[];
  briefs: Map<string, Brief>;
  onUpdate: (b: Brief) => void;
  title?: string;
  showTitles?: boolean;
}) {
  if (!items.length) return null;
  const ready = items.filter((i) => i.nudge.state === 'ready').length;
  return (
    <section className="card section waiting" aria-label={title}>
      <div className="section-head">
        <h2>
          {title}
          <span className="count">{items.length}</span>
        </h2>
        <span className="hint">{ready ? `${ready} reminder${ready === 1 ? '' : 's'} ready to send.` : 'Reminders are offered after a few quiet days.'}</span>
      </div>
      <ul className="wait-list">
        {items.map((i) => {
          const b = briefs.get(i.briefId);
          return b ? <WaitRow key={`${i.key}-${i.nudge.state}`} brief={b} item={i} onUpdate={onUpdate} showTitle={showTitles} /> : null;
        })}
      </ul>
    </section>
  );
}
