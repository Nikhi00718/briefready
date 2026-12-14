// Delivery to payment (docs/INVOICE.md): delivery acceptance, invoice with UPI, reminders, evidence pack.
import { useEffect, useMemo, useState } from 'react';
import {
  billableLines,
  checkProfile,
  createInvoice,
  encodePayload,
  evidencePack,
  invoiceRequest,
  lateStatus,
  LinkError,
  linkFor,
  markPaid,
  MSME_DEFAULT_DAYS,
  MSME_MAX_DAYS,
  pendingAgreement,
  recordReminder,
  reminderMessage,
  requestDelivery,
  requestFor,
  revokeAgreement,
  rupees,
  tr,
  setDeliverable,
  signedAgreement,
  type Brief,
  type Invoice,
  type PayeeProfile,
} from '../../engine';
import { loadPayee, nextInvoiceNumber, savePayee } from '../../storage/store';
import { catalogFor, LanguagePicker, useCatalog } from '../lang';
import { withRelay } from '../relay';
import { baseUrl } from '../router';
import { copyText, download, slugify, useToast, whatsappUrl } from '../util';
import { ShareLink } from './SignoffPanels';

type Update = (b: Brief) => void;
const date = (iso: string) => new Date(iso).toLocaleDateString();

function DeliveryCard({ brief, update }: { brief: Brief; update: Update }) {
  const dels = brief.deliverables.filter((d) => d.text.trim());
  const done = dels.filter((d) => d.done).length;
  const pending = pendingAgreement(brief, 'delivery');
  const last = [...(brief.agreements ?? [])].reverse().find((a) => a.kind === 'delivery');
  return (
    <section className="card section" id="delivery">
      <div className="section-head">
        <h2>1 · Delivery</h2>
        <span className="hint">Tick what you delivered, then ask the client to accept it. Payment terms count from that day.</span>
      </div>
      {brief.delivery ? (
        <div className="notice good">
          <strong>Delivery accepted by {brief.delivery.by}</strong> on {date(brief.delivery.acceptedAt)}.
        </div>
      ) : (
        <>
          <ul className="checklist">
            {dels.map((d) => (
              <li key={d.id}>
                <label>
                  <input type="checkbox" checked={d.done} onChange={(e) => update(setDeliverable(brief, d.id, { done: e.target.checked }))} /> {d.text}
                </label>
              </li>
            ))}
          </ul>
          {last?.declined && !pending && (
            <div className="notice bad mt">
              {last.declined.name} did not accept yet: “{last.declined.note || 'no note'}”
            </div>
          )}
          {pending ? (
            <div className="mt">
              <p className="small">
                <span className="tag blue">Waiting for the client</span> sent {date(pending.at)}
              </p>
              <ShareLink req={requestFor(brief, pending.n)!} brief={brief} update={update} />
              <button className="btn sm ghost mt" onClick={() => update(revokeAgreement(brief, pending.n))}>
                Withdraw
              </button>
            </div>
          ) : (
            <button className="btn primary mt" disabled={!done} onClick={async () => update(requestDelivery(brief, new Date(), await catalogFor(brief)).brief)}>
              Ask the client to accept delivery ({done} of {dels.length} delivered)
            </button>
          )}
        </>
      )}
    </section>
  );
}

function useInvoiceLink(brief: Brief, inv: Invoice): string | null {
  const [link, setLink] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    withRelay(invoiceRequest(brief, inv), brief.id)
      .then(encodePayload)
      .then((p) => live && setLink(linkFor('i', p, baseUrl())));
    return () => {
      live = false;
    };
  }, [inv.id]);
  return link;
}

function InvoiceRow({ brief, inv, update }: { brief: Brief; inv: Invoice; update: Update }) {
  const toast = useToast();
  const link = useInvoiceLink(brief, inv);
  const cat = useCatalog(inv.translated?.lang);
  const [paying, setPaying] = useState(false);
  const [amount, setAmount] = useState(String(inv.due));
  const [ref, setRef] = useState('');
  const s = lateStatus(inv);
  const daysLeft = Math.ceil((Date.parse(inv.dueAt) - Date.now()) / 864e5);
  // Messages in the language the invoice was made in (docs/LANGUAGES.md).
  const sendText = !link
    ? ''
    : cat
      ? tr(cat, 'msg.invoice', { name: brief.clientName ? ` ${brief.clientName}` : '', no: inv.number, amount: rupees(inv.due), title: brief.title, date: date(inv.dueAt), link })
      : `Hi${brief.clientName ? ' ' + brief.clientName : ''}! Invoice ${inv.number} for ${rupees(inv.due)} for "${brief.title}", due by ${date(inv.dueAt)}. You can pay by UPI here: ${link}`;
  const reminder = link ? reminderMessage(brief, inv, link, new Date(), cat ?? undefined) : '';
  return (
    <div className="co card-inner mt">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
        <strong>
          {inv.number} · {rupees(inv.due)}
        </strong>
        {inv.status === 'paid' ? (
          <span className="tag confirmed">Paid {date(inv.paid!.at)}</span>
        ) : s.daysLate > 0 ? (
          <span className="tag risk">{s.daysLate} days late</span>
        ) : (
          <span className="tag blue">Due in {daysLeft} day{daysLeft === 1 ? '' : 's'}</span>
        )}
      </div>
      <p className="small muted">
        Due {date(inv.dueAt)} · {inv.dueDays} days from {inv.basis === 'acceptance' ? 'delivery acceptance' : 'the invoice date'}
        {inv.msme ? ' · MSMED Act terms' : ''}
      </p>
      {inv.status !== 'paid' && s.interest !== undefined && s.interest > 0 && (
        <div className="notice">
          Interest owed under Section 16 of the MSMED Act so far: about <strong>{rupees(s.interest)}</strong> ({s.annualRate}% a year, monthly rests). An estimate, not legal advice.
        </div>
      )}
      {inv.status !== 'paid' && inv.msme && !inv.payee.bankRate && s.daysLate > 0 && <p className="small muted">Add the RBI Bank Rate in your details to estimate the interest owed.</p>}
      <details>
        <summary className="small">Invoice text</summary>
        <pre className="agreement" tabIndex={0}>{inv.text}</pre>
      </details>
      {inv.status !== 'paid' && link && (
        <div className="row mt" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
          <a className="btn sm primary wa" href={whatsappUrl(s.daysLate > 0 || inv.reminders?.length ? reminder : sendText)} target="_blank" rel="noopener noreferrer" onClick={() => (s.daysLate > 0 ? update(recordReminder(brief, inv.id)) : undefined)}>
            {s.daysLate > 0 ? 'Send reminder on WhatsApp' : 'Send invoice on WhatsApp'}
          </a>
          <button className="btn sm" onClick={async () => toast((await copyText(s.daysLate > 0 ? reminder : sendText)) ? 'Message copied.' : 'Copy failed.')}>
            Copy message
          </button>
          <a className="btn sm ghost" href={link} target="_blank" rel="noopener noreferrer">
            Preview client page
          </a>
          <button className="btn sm ghost" onClick={() => setPaying((v) => !v)}>
            Mark as paid
          </button>
        </div>
      )}
      {paying && inv.status !== 'paid' && (
        <form
          className="row mt"
          style={{ gap: '0.5rem', flexWrap: 'wrap', alignItems: 'end' }}
          onSubmit={(e) => {
            e.preventDefault();
            update(markPaid(brief, inv.id, { amount: Number(amount.replace(/[^\d]/g, '')), ref }));
            toast(`${inv.number} marked as paid.`);
          }}
        >
          <label className="field">
            Amount received (₹)
            <input className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label className="field">
            UPI reference (optional)
            <input className="input" value={ref} maxLength={80} onChange={(e) => setRef(e.target.value)} />
          </label>
          <button className="btn sm primary">Save</button>
        </form>
      )}
    </div>
  );
}

function InvoiceCard({ brief, update }: { brief: Brief; update: Update }) {
  const toast = useToast();
  const [payee, setPayee] = useState<Partial<PayeeProfile>>(() => ({ name: brief.freelancerName || undefined, ...loadPayee() }));
  const [number, setNumber] = useState(() => nextInvoiceNumber());
  const billable = useMemo(() => billableLines(brief), [brief]);
  const [amount, setAmount] = useState('');
  const [advance, setAdvance] = useState('');
  const [days, setDays] = useState(String(MSME_DEFAULT_DAYS));
  const [gst, setGst] = useState('');
  const [error, setError] = useState<string | null>(null);
  const check = checkProfile(payee);
  const signed = signedAgreement(brief);
  const set = (k: keyof PayeeProfile) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setPayee((p) => ({ ...p, [k]: k === 'bankRate' ? (e.target.value ? Number(e.target.value) : undefined) : e.target.value }));

  async function issue() {
    setError(null);
    try {
      const n = (s: string) => (s.trim() ? Number(s.replace(/[^\d.]/g, '')) : undefined);
      const next = createInvoice(brief, check.profile, { number, amount: n(amount), advance: n(advance), dueDays: n(days), gstRate: n(gst), catalog: await catalogFor(brief) });
      savePayee(check.profile);
      update(next);
      setNumber(nextInvoiceNumber());
      toast('Invoice ready. Send it to the client.');
    } catch (e) {
      setError(e instanceof LinkError ? e.message : 'Could not create the invoice.');
    }
  }

  return (
    <section className="card section" id="invoice">
      <div className="section-head">
        <h2>2 · Invoice and payment</h2>
        <span className="hint">Bills what the client approved. The client pays by UPI from the link; BriefReady never handles money.</span>
      </div>
      {!signed && <p className="small muted">Tip: get the brief signed first, so the invoice names the agreed price and the client's signature.</p>}
      <ul className="small">
        {billable.lines.map((l, i) => (
          <li key={i}>
            {l.label}: {billable.needsAmount && i === 0 ? <em>price still a range — enter the amount below</em> : rupees(l.amount)}
          </li>
        ))}
      </ul>
      <div className="rates">
        <label className="field">
          Your name or business
          <input className="input" value={payee.name ?? ''} onChange={set('name')} maxLength={80} />
          {check.errors.name && payee.name !== undefined && <span className="tiny" style={{ color: 'var(--clay)' }}>{check.errors.name}</span>}
        </label>
        <label className="field">
          UPI ID
          <input className="input" value={payee.upi ?? ''} onChange={set('upi')} placeholder="yourname@okbank" />
          {check.errors.upi && payee.upi && <span className="tiny" style={{ color: 'var(--clay)' }}>{check.errors.upi}</span>}
        </label>
        <label className="field">
          Udyam number (optional)
          <input className="input" value={payee.udyam ?? ''} onChange={set('udyam')} placeholder="UDYAM-KR-03-0012345" />
          {check.errors.udyam && <span className="tiny" style={{ color: 'var(--clay)' }}>{check.errors.udyam}</span>}
        </label>
        <label className="field">
          GSTIN (optional)
          <input className="input" value={payee.gstin ?? ''} onChange={set('gstin')} placeholder="29ABCDE1234F1Z5" />
          {check.errors.gstin && <span className="tiny" style={{ color: 'var(--clay)' }}>{check.errors.gstin}</span>}
        </label>
        {payee.udyam && (
          <label className="field">
            RBI Bank Rate, % (for late interest)
            <input className="input" inputMode="decimal" value={payee.bankRate ?? ''} onChange={set('bankRate')} placeholder="check rbi.org.in" />
          </label>
        )}
        <label className="field">
          Invoice number
          <input className="input" value={number} onChange={(e) => setNumber(e.target.value)} maxLength={40} />
        </label>
        {billable.needsAmount && (
          <label className="field">
            Amount for the work (₹)
            <input className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
        )}
        <label className="field">
          Advance already received (₹)
          <input className="input" inputMode="numeric" value={advance} onChange={(e) => setAdvance(e.target.value)} placeholder="0" />
        </label>
        <label className="field">
          Pay within (days){payee.udyam ? ` — max ${MSME_MAX_DAYS} under the MSMED Act` : ''}
          <input className="input" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
        </label>
        {payee.gstin && (
          <label className="field">
            GST rate, %
            <input className="input" inputMode="decimal" value={gst} onChange={(e) => setGst(e.target.value)} placeholder="18" />
          </label>
        )}
      </div>
      {error && <div className="notice bad mt">{error}</div>}
      <button className="btn primary mt" disabled={!check.ok} onClick={issue}>
        Create invoice
      </button>
      <p className="tiny muted mt">
        Your details stay in this browser. With a Udyam number, the invoice states the MSMED Act payment terms (Sections 15 and 16). Check GST and legal terms with your CA.
      </p>
      {[...(brief.invoices ?? [])].reverse().map((inv) => (
        <InvoiceRow key={`${inv.id}-${inv.status}-${inv.reminders?.length ?? 0}`} brief={brief} inv={inv} update={update} />
      ))}
    </section>
  );
}

export function PaymentPanel({ brief, update }: { brief: Brief; update: Update }) {
  const hasRecords = (brief.agreements ?? []).some((a) => a.signed) || (brief.invoices ?? []).length > 0;
  return (
    <div className="payment">
      <LanguagePicker brief={brief} update={update} compact />
      <DeliveryCard brief={brief} update={update} />
      <InvoiceCard brief={brief} update={update} />
      <section className="card section" id="evidence">
        <div className="section-head">
          <h2>3 · Evidence pack</h2>
          <span className="hint">If payment is late: every approved text with its fingerprint, the invoice, reminders and the original message, in one file.</span>
        </div>
        <button className="btn" disabled={!hasRecords} onClick={() => download(`${slugify(brief.title)}-evidence.md`, evidencePack(brief))}>
          Download evidence pack (.md)
        </button>
      </section>
    </div>
  );
}
