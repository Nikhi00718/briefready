// Client-facing invoice page (docs/INVOICE.md). No login. The invoice text comes from the link and is
// checked against its fingerprint; the UPI amount and ID must be the ones printed in that text.
// In the client's language when the link carries one (docs/LANGUAGES.md).
import { useEffect, useState } from 'react';
import { decodePayload, encodePayload, LinkError, paidReport, rupees, splitBilingual, upiLinkFor, validateInvoiceRequest, type InvoiceRequest } from '../../engine';
import { Qr } from '../components/Qr';
import { useClientLang } from '../lang';
import { postReply } from '../relay';
import { copyText, useToast } from '../util';

export function InvoicePage({ payload }: { payload: string }) {
  const toast = useToast();
  const [inv, setInv] = useState<InvoiceRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lang = useClientLang(inv?.l);
  const { t } = lang;

  useEffect(() => {
    decodePayload(payload)
      .then((raw) => setInv(validateInvoiceRequest(raw)))
      .catch((e) => setError(e instanceof LinkError ? e.message : 'This link could not be opened.'));
  }, [payload]);

  if (error) {
    return (
      <div className="client card">
        <h1>{t('inv.cantOpen')}</h1>
        <p>{error}</p>
      </div>
    );
  }
  if (!inv || !lang.ready) return <div className="client muted">Opening…</div>;

  const link = upiLinkFor(inv);
  const due = new Date(inv.due);
  const late = Math.floor((Date.now() - inv.due) / 864e5);
  const parts = splitBilingual(inv.d);
  const primary = parts.translated && !lang.english ? parts.translated.text : parts.english;
  const secondary = parts.translated ? (lang.english ? parts.translated.text : parts.english) : undefined;

  return (
    <div className="client" lang={lang.english ? 'en' : inv.l}>
      {lang.local && (
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn sm ghost lang-toggle" onClick={lang.toggle}>
            {lang.toggleLabel}
          </button>
        </div>
      )}
      <h1>{t('inv.title', { no: inv.no, title: inv.t })}</h1>
      <div className="pay-box qcard">
        <div className="pay-amount">{rupees(inv.am)}</div>
        <div className="small">
          {t('inv.to', { name: inv.pn })} ·{' '}
          {late > 0 ? <span style={{ color: 'var(--red)' }}>{t('inv.late', { n: late, date: due.toLocaleDateString() })}</span> : <>{t('inv.dueBy', { date: due.toLocaleDateString() })}</>}
        </div>
        <a className="btn primary big mt" href={link}>
          {t('inv.pay', { amount: rupees(inv.am) })}
        </a>
        <p className="tiny muted mt">{t('inv.opens')}</p>
        <Qr text={link} label={`UPI ${rupees(inv.am)} → ${inv.pn}`} />
        <div className="row mt" style={{ gap: '0.5rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <code className="upi-id">{inv.pa}</code>
          <button className="btn sm ghost" onClick={async () => toast((await copyText(inv.pa)) ? t('inv.upiCopied') : t('ui.copyFailed'))}>
            {t('inv.copyUpi')}
          </button>
        </div>
        <p className="small mt" style={{ color: 'var(--ochre)' }}>
          {t('inv.check', { name: inv.pn })}
        </p>
        {inv.x && inv.b && <PaidNote inv={inv} t={t} />}
      </div>
      <pre className="agreement" tabIndex={0}>{primary}</pre>
      {secondary && (
        <details className="mt">
          <summary className="small">{lang.english ? lang.toggleLabel : 'English'}</summary>
          <pre className="agreement" tabIndex={0}>{secondary}</pre>
        </details>
      )}
      <p className="tiny muted">{t('inv.fingerprint', { fp: inv.h.slice(0, 12) })}</p>
      <p className="client-note">{t('inv.note', { name: inv.pn })}</p>
    </div>
  );
}

/** "I've paid": the client tells the freelancer, sealed through the relay. A note, not proof of payment. */
function PaidNote({ inv, t }: { inv: InvoiceRequest; t: ReturnType<typeof useClientLang>['t'] }) {
  const [open, setOpen] = useState(false);
  const [ref, setRef] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const key = `briefready.v1.paid.${inv.no}.${inv.h.slice(0, 12)}`;
  const already = (() => {
    try {
      return localStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  })();
  if (state === 'sent' || already) return <p className="notice ok mt small">{t('inv.told', { name: inv.pn })}</p>;
  if (!open) {
    return (
      <p className="small mt">
        {t('inv.paidQ')}{' '}
        <button className="btn sm" onClick={() => setOpen(true)}>
          {t('inv.paidBtn')}
        </button>
      </p>
    );
  }
  return (
    <form
      className="paid-note mt"
      onSubmit={async (e) => {
        e.preventDefault();
        setState('sending');
        try {
          const ok = await postReply(inv.x!, 'p', await encodePayload(paidReport(inv, ref)));
          if (!ok) throw new Error('relay');
          try {
            localStorage.setItem(key, '1');
          } catch {
            /* ignore */
          }
          setState('sent');
        } catch {
          setState('failed');
        }
      }}
    >
      <label className="field">
        {t('inv.ref')}
        <input className="input" value={ref} inputMode="numeric" maxLength={40} onChange={(e) => setRef(e.target.value)} />
      </label>
      <button className="btn primary mt" disabled={state === 'sending'}>
        {t('inv.tell', { name: inv.pn })}
      </button>
      {state === 'failed' && <p className="notice bad small mt">{t('inv.tellFailed', { name: inv.pn })}</p>}
    </form>
  );
}
