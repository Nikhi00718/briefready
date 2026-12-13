// Sign-off and change orders on the freelancer's side (docs/SIGNOFF.md).
import { useEffect, useMemo, useState } from 'react';
import {
  buildQuote,
  changesSinceSigned,
  createSignoff,
  changeOrderDays,
  draftChangeOrder,
  editChangeOrder,
  encodePayload,
  linkFor,
  pendingAgreement,
  requestFor,
  revokeAgreement,
  rupees,
  sendChangeOrder,
  tr,
  workDays,
  signedAgreement,
  type Brief,
  type Catalog,
  type ChangeOrder,
  type SignRequest,
} from '../../engine';
import { catalogFor, LanguagePicker, useCatalog } from '../lang';
import { baseUrl } from '../router';
import { withRelay } from '../relay';
import { EmailButton } from './EmailButton';
import { copyText, useToast, whatsappUrl } from '../util';

type Update = (b: Brief) => void;

const fp = (h: string) => h.slice(0, 12).replace(/(.{4})/g, '$1 ').trim();
const day = (iso: string) => new Date(iso).toLocaleString();

async function linkOf(req: SignRequest): Promise<string> {
  return linkFor('s', await encodePayload(await withRelay(req, req.b)), baseUrl());
}

function inviteText(req: SignRequest, link: string, cat?: Catalog | null): string {
  // In the client's language when the request carries one (docs/LANGUAGES.md).
  if (cat && req.l === cat.lang) {
    const key = req.k === 'delivery' ? 'msg.inviteDelivery' : req.k === 'change' ? 'msg.inviteChange' : 'msg.inviteBrief';
    return tr(cat, key, { name: req.c ? ` ${req.c}` : '', title: req.t, link });
  }
  if (req.k === 'delivery')
    return `Hi${req.c ? ' ' + req.c : ''}! The work for "${req.t}" is delivered. Please check the delivery list and accept it in one tap (no sign-in): ${link}`;
  return req.k === 'change'
    ? `Hi${req.c ? ' ' + req.c : ''}! Here is the change order for "${req.t}" with the price for the extra work. Please open it, check it and approve it in one tap (no sign-in): ${link}`
    : `Hi${req.c ? ' ' + req.c : ''}! Here is our agreement for "${req.t}": what I will deliver, the price and what is not included. Please read it and sign in one tap (no sign-in needed): ${link}`;
}

export function ShareLink({ req, brief, update }: { req: SignRequest; brief: Brief; update: Update }) {
  const toast = useToast();
  const cat = useCatalog(req.l);
  const [link, setLink] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    linkOf(req).then((l) => live && setLink(l));
    return () => {
      live = false;
    };
  }, [req.n, req.a]);
  if (!link) return <p className="small muted">Preparing the link…</p>;
  return (
    <div className="row mt" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
      <a className="btn sm primary wa" href={whatsappUrl(inviteText(req, link, cat))} target="_blank" rel="noopener noreferrer">
        Send on WhatsApp
      </a>
      <button className="btn sm" onClick={async () => toast((await copyText(inviteText(req, link, cat))) ? 'Message with the link copied.' : 'Copy failed.')}>
        Copy message
      </button>
      <EmailButton
        brief={brief}
        subject={req.k === 'delivery' ? `Delivery of "${req.t}": please check and accept` : req.k === 'change' ? `Change order for "${req.t}"` : `Our agreement for "${req.t}"`}
        body={inviteText(req, link, cat)}
        kind={`${req.k === 'brief' ? 'agreement' : req.k === 'change' ? 'change order' : 'delivery'} ${req.a}`}
        onSent={update}
      />
      <a className="btn sm ghost" href={link} target="_blank" rel="noopener noreferrer">
        Preview client page
      </a>
    </div>
  );
}

export function SignoffPanel({ brief, update }: { brief: Brief; update: Update }) {
  const toast = useToast();
  const q = useMemo(() => buildQuote(brief), [brief]);
  const exact = Math.round(q.total[0]) === Math.round(q.total[1]);
  const [price, setPrice] = useState<string>(exact ? String(Math.round(q.total[0])) : '');
  const signed = signedAgreement(brief);
  const pending = pendingAgreement(brief, 'brief');
  const lastBrief = [...(brief.agreements ?? [])].reverse().find((a) => a.kind === 'brief');
  const declined = lastBrief?.declined ? lastBrief : undefined;
  const diff = useMemo(() => changesSinceSigned(brief), [brief]);
  const open = brief.slots.filter((s) => s.status === 'missing' || s.status === 'unclear').length;

  async function send() {
    const n = Number(price.replace(/[^\d]/g, ''));
    const { brief: next } = createSignoff(brief, { price: price.trim() && n > 0 ? n : undefined, catalog: await catalogFor(brief) });
    update(next);
    toast('Agreement ready. Send the link to the client.');
  }

  return (
    <section className="card section signoff" id="signoff">
      <div className="section-head">
        <h2>Client sign-off</h2>
        <span className="hint">The client approves this exact version in one tap. Its fingerprint proves which text they signed.</span>
      </div>
      <LanguagePicker brief={brief} update={update} compact />

      {signed && (
        <div className="notice good">
          <strong>Signed by {signed.signed!.name}</strong> on {day(signed.signed!.at)} · agreement {signed.n} · fingerprint <code>{fp(signed.hash)}</code>
          {signed.price !== undefined && <> · {rupees(signed.price)} fixed</>}
        </div>
      )}
      {signed && (diff.added.length > 0 || diff.removed.length > 0) && (
        <div className="notice mt">
          <strong>Changed since it was signed:</strong>
          <ul className="diff">
            {diff.added.map((l, i) => (
              <li key={`a${i}`} className="add">
                + {l}
              </li>
            ))}
            {diff.removed.map((l, i) => (
              <li key={`r${i}`} className="del">
                − {l}
              </li>
            ))}
          </ul>
          <span className="small muted">The signature covers the old text. Send the new version for sign-off, or add new work as a change order.</span>
        </div>
      )}
      {declined && !pending && (
        <div className="notice bad mt">
          <strong>{declined.declined!.name} asked for changes</strong> to agreement {declined.n}: “{declined.declined!.note || 'no note'}”
        </div>
      )}

      {pending ? (
        <div className="mt">
          <p className="small">
            <span className="tag blue">Waiting for signature</span> Agreement {pending.n} sent {day(pending.at)} · fingerprint <code>{fp(pending.hash)}</code> · link expires {day(pending.expires)}
          </p>
          <ShareLink req={requestFor(brief, pending.n)!} brief={brief} update={update} />
          <button className="btn sm ghost mt" onClick={() => update(revokeAgreement(brief, pending.n))}>
            Withdraw this link
          </button>
          <details className="mt">
            <summary className="small">The exact text the client will sign</summary>
            <pre className="agreement" tabIndex={0}>{pending.text}</pre>
          </details>
        </div>
      ) : (
        <div className="mt">
          {open > 0 && (
            <p className="small muted">
              {open} decision{open === 1 ? ' is' : 's are'} still open; the agreement lists {open === 1 ? 'it' : 'them'} as "still to decide", not as agreed.
            </p>
          )}
          <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap', alignItems: 'end' }}>
            <label className="field" style={{ minWidth: 220 }}>
              Agreed price (optional, ₹)
              <input className="input" inputMode="numeric" placeholder={`Quote: ${rupees(q.total[0])} – ${rupees(q.total[1])}`} value={price} onChange={(e) => setPrice(e.target.value)} />
            </label>
            <button className="btn primary" onClick={send}>
              {signed || declined ? 'Send new version for sign-off' : 'Send for client sign-off'}
            </button>
          </div>
          <p className="tiny muted mt">
            Leave the price empty to send the estimate range. Nothing is stored on a server; the agreement travels in the link. A signature records who
            typed which name for which exact text; it is not a certified e-signature.
          </p>
        </div>
      )}
    </section>
  );
}

function ChangeOrderCard({ brief, co, update }: { brief: Brief; co: ChangeOrder; update: Update }) {
  const [draft, setDraft] = useState(() => co.lines.map((l) => ({ label: l.label, amount: String(l.amount), days: l.days === undefined ? '' : String(l.days) })));
  const editable = co.status === 'draft' || co.status === 'declined';
  const pending = pendingAgreement(brief, 'change', co.id);
  const done = brief.agreements?.find((a) => a.changeOrderId === co.id && (a.signed || a.declined) && !a.revoked && a.n === Math.max(...brief.agreements!.filter((x) => x.changeOrderId === co.id).map((x) => x.n)));
  const total = co.lines.reduce((s, l) => s + l.amount, 0);
  const extra = changeOrderDays(co);
  const hasDays = extra !== undefined || editable;
  const tag: Record<ChangeOrder['status'], [string, string]> = {
    draft: ['neutral', 'Draft'],
    sent: ['blue', 'Waiting for approval'],
    approved: ['confirmed', 'Approved'],
    declined: ['risk', 'Changes asked'],
  };
  const edits = () =>
    draft.map((d, i) => {
      const days = d.days.trim() === '' ? undefined : Number(d.days.replace(/[^\d.]/g, ''));
      return { label: d.label, amount: Number(d.amount.replace(/[^\d]/g, '')), days: days === co.lines[i]?.days ? undefined : days };
    });
  function save() {
    update(editChangeOrder(brief, co.id, edits()));
  }
  return (
    <div className="co card-inner mt">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <strong>Change order {co.n}</strong>
        <span className={`tag ${tag[co.status][0]}`}>{tag[co.status][1]}</span>
      </div>
      <p className="small muted">“{co.message.slice(0, 200)}”</p>
      <table className="quote-lines">
        <tbody>
          {co.lines.map((l, i) => (
            <tr key={i}>
              <td>
                {editable ? (
                  <input className="input" value={draft[i]?.label ?? l.label} onChange={(e) => setDraft((d) => d.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} onBlur={save} aria-label="Work item" />
                ) : (
                  <strong>{l.label}</strong>
                )}
                <div className="small receipt">“{l.quote}”</div>
                {l.priced === 'none' && <div className="small" style={{ color: 'var(--ochre)' }}>Not in your rates — set the amount.</div>}
              </td>
              <td className="amt" style={{ width: '8.5rem' }}>
                {editable ? (
                  <input
                    className="input"
                    inputMode="numeric"
                    value={draft[i]?.amount ?? String(l.amount)}
                    onChange={(e) => setDraft((d) => d.map((x, k) => (k === i ? { ...x, amount: e.target.value } : x)))}
                    onBlur={save}
                    aria-label={`Amount for ${l.label}`}
                  />
                ) : (
                  rupees(l.amount)
                )}
              </td>
              {hasDays && (
                <td className="amt" style={{ width: '6.5rem' }}>
                  {editable ? (
                    <input
                      className="input"
                      inputMode="decimal"
                      value={draft[i]?.days ?? ''}
                      placeholder="days"
                      onChange={(e) => setDraft((d) => d.map((x, k) => (k === i ? { ...x, days: e.target.value } : x)))}
                      onBlur={save}
                      aria-label={`Extra working days for ${l.label}`}
                    />
                  ) : l.days !== undefined ? (
                    <span className="small">{workDays(l.days)}</span>
                  ) : null}
                </td>
              )}
            </tr>
          ))}
          <tr className="total">
            <td>
              <strong>Total added</strong>
            </td>
            <td className="amt">
              <strong>{rupees(total)}</strong>
            </td>
            {hasDays && <td className="amt small">{extra !== undefined ? <strong>+{workDays(extra)}</strong> : null}</td>}
          </tr>
        </tbody>
      </table>
      {co.status === 'approved' && done?.signed && (
        <p className="small">
          Approved by <strong>{done.signed.name}</strong> on {day(done.signed.at)} · fingerprint <code>{fp(done.hash)}</code>. The work is in the brief and the quote.
        </p>
      )}
      {co.status === 'declined' && done?.declined && (
        <p className="small">
          {done.declined.name} asked for changes: “{done.declined.note || 'no note'}”. Edit the amounts and send again.
        </p>
      )}
      {pending && (
        <>
          <ShareLink req={requestFor(brief, pending.n)!} brief={brief} update={update} />
          <button className="btn sm ghost mt" onClick={() => update(revokeAgreement(brief, pending.n))}>
            Withdraw
          </button>
        </>
      )}
      {editable && (
        <button
          className="btn sm primary mt"
          disabled={total <= 0}
          onClick={async () => {
            const next = editChangeOrder(brief, co.id, edits());
            update(sendChangeOrder(next, co.id, new Date(), await catalogFor(next)).brief);
          }}
        >
          Send for approval
        </button>
      )}
    </div>
  );
}

export function ChangeOrdersPanel({ brief, update }: { brief: Brief; update: Update }) {
  const last = brief.changeChecks[0];
  const canDraft = last && last.outOfScope.length > 0 && !(brief.changeOrders ?? []).some((c) => c.checkId === last.id);
  const list = [...(brief.changeOrders ?? [])].reverse();
  if (!canDraft && !list.length) return null;
  return (
    <section className="card section" id="change-orders">
      <div className="section-head">
        <h2>Change orders</h2>
        <span className="hint">New work, priced from your rates, approved by the client in one tap.</span>
      </div>
      {canDraft && (
        <button className="btn primary sm" onClick={() => update(draftChangeOrder(brief, last.id))}>
          Make a change order for the new work ({last.outOfScope.length})
        </button>
      )}
      {list.map((co) => (
        <ChangeOrderCard key={`${co.id}-${co.status}-${co.lines.map((l) => `${l.amount}:${l.days ?? ''}`).join('-')}`} brief={brief} co={co} update={update} />
      ))}
    </section>
  );
}
