// Client-facing sign page (docs/SIGNOFF.md). No login, no tracking. The agreement text comes from
// the link; it is checked against its fingerprint before it can be signed. The decision goes back
// as a reply link the client sends. In the client's language when the link carries one
// (docs/LANGUAGES.md): both versions are shown and both are covered by the one fingerprint.
import { useEffect, useState } from 'react';
import { decodePayload, encodePayload, isExpired, langName, LinkError, linkFor, signReply, splitBilingual, validateSignRequest, type Key, type SignRequest } from '../../engine';
import { useClientLang } from '../lang';
import { postReply } from '../relay';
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
  const [done, setDone] = useState<{ message: string; approved: boolean; relayed: boolean } | null>(null);
  const lang = useClientLang(req?.l);
  const { t } = lang;

  useEffect(() => {
    decodePayload(payload)
      .then((raw) => {
        const r = validateSignRequest(raw);
        if (isExpired(r)) setError('expired');
        setReq(r);
        setName(r.c ?? '');
      })
      .catch((e) => setError(e instanceof LinkError ? e.message : 'This link could not be opened.'));
  }, [payload]);

  if (error && !req) {
    return (
      <div className="client card">
        <h1>{t('ui.cantOpen')}</h1>
        <p>{error}</p>
      </div>
    );
  }
  if (!req || !lang.ready) return <div className="client muted">Opening…</div>;

  const kind = req.k === 'change' ? 'Change' : req.k === 'delivery' ? 'Delivery' : 'Brief';
  const k = (prefix: string) => `${prefix}${kind}` as Key;
  const parts = splitBilingual(req.d);
  const primary = parts.translated && !lang.english ? parts.translated.text : parts.english;
  const secondary = parts.translated ? (lang.english ? parts.translated.text : parts.english) : undefined;
  const errorText = error === 'expired' ? t('sign.expired') : error;

  async function finish(decision: 'approve' | 'changes') {
    try {
      const r = signReply(req!, decision, name, note);
      const encoded = await encodePayload(r);
      const link = linkFor('k', encoded, baseUrl());
      // With the answer relay, the decision reaches the freelancer now, sealed (docs/SENDING.md).
      const relayed = req!.x ? await postReply(req!.x, 'k', encoded) : false;
      const vars = { title: req!.t, fp: fp(req!.h), name: r.name, note: note.trim() || '…' };
      const line = decision === 'approve' ? t(k('sign.msg'), vars) : t('sign.msgRequest', vars);
      // The freelancer gets the client's words and the link; the link carries the decision itself.
      const message = `${line}\n\n${decision === 'approve' ? 'Open to record it' : 'Open to see it'}: ${link}`;
      setDone({ message, approved: decision === 'approve', relayed });
      window.scrollTo(0, 0);
    } catch (e) {
      toast(e instanceof LinkError ? e.message : 'Something went wrong.');
    }
  }

  if (done) {
    return (
      <div className="client" lang={lang.english ? 'en' : req.l}>
        <div className="qcard">
          <h1 style={{ marginTop: 0 }}>{done.relayed ? t('ui.relaySent', { name: req.f ?? t('ui.theSender') }) : done.approved ? t(k('sign.done')) : t('sign.doneRequest')}</h1>
          <p>{t(done.relayed ? 'sign.relaySentBody' : 'sign.doneBody', { name: req.f ?? t('ui.theSender') })}</p>
          <div className="row mt" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
            <a className="btn primary big wa" href={whatsappUrl(done.message)} target="_blank" rel="noopener noreferrer">
              {t('ui.sendWa')}
            </a>
            <button className="btn big" onClick={async () => toast((await copyText(done.message)) ? t('ui.copied') : t('ui.copyFailed'))}>
              {t('sign.copyMsg')}
            </button>
          </div>
          <button className="btn ghost mt" onClick={() => setDone(null)}>
            {t('ui.back')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="client" lang={lang.english ? 'en' : req.l}>
      {lang.local && (
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn sm ghost lang-toggle" onClick={lang.toggle}>
            {lang.toggleLabel}
          </button>
        </div>
      )}
      <h1>{t(k('sign.title'), { title: req.t })}</h1>
      {req.f && <p className="muted small">{t('ui.from', { name: req.f })}</p>}
      <p className="small">
        {t('sign.read')} {t(k('sign.help'))} {t('sign.helpAsk')}
      </p>
      {parts.translated && (
        <p className="small" style={{ color: 'var(--ochre)' }}>
          {t('sign.both', { language: langName(parts.translated.lang) })}
        </p>
      )}
      {errorText && <div className="notice bad">{errorText}</div>}
      <pre className="agreement" tabIndex={0}>{primary}</pre>
      {secondary && (
        <details className="mt">
          <summary className="small">{lang.english ? lang.toggleLabel : 'English'}</summary>
          <pre className="agreement" tabIndex={0}>{secondary}</pre>
        </details>
      )}
      <p className="tiny muted">{t('sign.fingerprint', { fp: fp(req.h) })}</p>
      {!asking ? (
        <div className="qcard mt">
          <label className="field">
            {t('sign.yourName')}
            <input className="input" value={name} maxLength={80} autoComplete="name" onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="row mt small" style={{ gap: '0.5rem', alignItems: 'flex-start' }}>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>{t(k('sign.agree'))}</span>
          </label>
          <div className="row mt" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
            <button className="btn primary big" disabled={!agree || !name.trim() || Boolean(error)} onClick={() => finish('approve')}>
              {t(k('sign.verb'))}
            </button>
            <button className="btn ghost" onClick={() => setAsking(true)}>
              {t('sign.ask')}
            </button>
          </div>
        </div>
      ) : (
        <div className="qcard mt">
          <label className="field">
            {t('sign.whatChange')}
            <textarea className="textarea" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('sign.placeholder')} />
          </label>
          <label className="field mt">
            {t('sign.yourName')}
            <input className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="row mt" style={{ gap: '0.5rem' }}>
            <button className="btn primary" disabled={!note.trim() || Boolean(error)} onClick={() => finish('changes')}>
              {t('sign.prepare')}
            </button>
            <button className="btn ghost" onClick={() => setAsking(false)}>
              {t('ui.back')}
            </button>
          </div>
        </div>
      )}
      <p className="client-note">{t('sign.note')}</p>
    </div>
  );
}
