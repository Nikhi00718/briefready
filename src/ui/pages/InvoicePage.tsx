// Client-facing invoice page (docs/INVOICE.md). No login. The invoice text comes from the link and is
// checked against its fingerprint; the UPI amount and ID must be the ones printed in that text.
import { useEffect, useState } from 'react';
import { decodePayload, LinkError, rupees, upiLinkFor, validateInvoiceRequest, type InvoiceRequest } from '../../engine';
import { Qr } from '../components/Qr';
import { copyText, useToast } from '../util';

export function InvoicePage({ payload }: { payload: string }) {
  const toast = useToast();
  const [inv, setInv] = useState<InvoiceRequest | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    decodePayload(payload)
      .then((raw) => setInv(validateInvoiceRequest(raw)))
      .catch((e) => setError(e instanceof LinkError ? e.message : 'This link could not be opened.'));
  }, [payload]);

  if (error) {
    return (
      <div className="client card">
        <h1>This invoice can't be opened</h1>
        <p>{error}</p>
      </div>
    );
  }
  if (!inv) return <div className="client muted">Opening…</div>;

  const link = upiLinkFor(inv);
  const due = new Date(inv.due);
  const late = Math.floor((Date.now() - inv.due) / 864e5);

  return (
    <div className="client">
      <h1>
        Invoice {inv.no} · {inv.t}
      </h1>
      <div className="pay-box qcard">
        <div className="pay-amount">{rupees(inv.am)}</div>
        <div className="small">
          to <strong>{inv.pn}</strong> · {late > 0 ? <span style={{ color: 'var(--red)' }}>{late} days past the due date ({due.toLocaleDateString()})</span> : <>due by {due.toLocaleDateString()}</>}
        </div>
        <a className="btn primary big mt" href={link}>
          Pay {rupees(inv.am)} with UPI
        </a>
        <p className="tiny muted mt">Opens your UPI app (GPay, PhonePe, Paytm, BHIM…) with the amount filled in. On a computer, scan the code with your phone.</p>
        <Qr text={link} label={`UPI payment code for ${rupees(inv.am)} to ${inv.pn}`} />
        <div className="row mt" style={{ gap: '0.5rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <code className="upi-id">{inv.pa}</code>
          <button className="btn sm ghost" onClick={async () => toast((await copyText(inv.pa)) ? 'UPI ID copied.' : 'Copy failed.')}>
            Copy UPI ID
          </button>
        </div>
        <p className="small mt" style={{ color: 'var(--ochre)' }}>
          Before you pay, check that your UPI app shows the name <strong>{inv.pn}</strong>.
        </p>
      </div>
      <pre className="agreement">{inv.d}</pre>
      <p className="tiny muted">Fingerprint {inv.h.slice(0, 12)} — checked: this is exactly the invoice that was sent, with the same amount and UPI ID.</p>
      <p className="client-note">BriefReady · no account, no tracking. Payment goes directly from your UPI app to {inv.pn}; BriefReady never handles money.</p>
    </div>
  );
}
