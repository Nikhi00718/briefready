// Client-facing answer page (FR-17). No login, no tracking. Questions come from
// the link itself; answers go back as a reply link the client sends.
// One question at a time, with Back / Skip / Next and a review before sending.
// In the client's language when the link carries one (docs/LANGUAGES.md): the client reads and taps
// in their language, and the reply carries the English option, so the freelancer's brief stays exact.
import { useEffect, useState } from 'react';
import { decodePayload, encodePayload, isExpired, LinkError, linkFor, validateQuestionPayload, type LinkQuestion, type QuestionPayload, type ReplyPayload } from '../../engine';
import { useClientLang } from '../lang';
import { postReply } from '../relay';
import { baseUrl } from '../router';
import { copyText, useToast, whatsappUrl } from '../util';

type T = ReturnType<typeof useClientLang>['t'];

function Steps({ at, t }: { at: 1 | 2 | 3; t: T }) {
  const names = [t('ui.step.answer'), t('ui.step.review'), t('ui.step.send')];
  return (
    <div className="steps-mini" aria-label={`${at} / 3: ${names[at - 1]}`}>
      {names.map((n, k) => (
        <span key={n} style={{ display: 'contents' }}>
          {k > 0 && <span className="sep" aria-hidden="true" />}
          <span className={k + 1 === at ? 'on' : undefined}>
            {k + 1} · {n}
          </span>
        </span>
      ))}
    </div>
  );
}

export function AnswerPage({ payload }: { payload: string }) {
  const toast = useToast();
  const [data, setData] = useState<QuestionPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [other, setOther] = useState<Record<string, string>>({});
  const [reply, setReply] = useState<{ link: string; message: string; relayed: boolean } | null>(null);
  const [step, setStep] = useState(0); // 0..n-1 = a question, n = review
  const lang = useClientLang(data?.l);
  const { t } = lang;

  useEffect(() => {
    decodePayload(payload)
      .then((raw) => {
        const p = validateQuestionPayload(raw);
        if (isExpired(p)) setError('expired');
        setData(p);
      })
      .catch((e) => setError(e instanceof LinkError ? e.message : 'This link could not be opened.'));
  }, [payload]);

  if (error && !data) {
    return (
      <div className="client card">
        <h1>{t('ui.cantOpen')}</h1>
        <p>{error}</p>
      </div>
    );
  }
  if (!data || !lang.ready) return <div className="client muted">Opening…</div>;

  // What the client sees, in their language unless they switched to English.
  const qText = (q: LinkQuestion) => (!lang.english && q.tl ? q.tl : q.t);
  const optText = (q: LinkQuestion, o: string) => {
    const i = q.o.indexOf(o);
    return !lang.english && q.ol && i >= 0 ? q.ol[i] : o;
  };
  const total = data.q.length;
  /** The English value sent back (options) plus anything typed under "Other". */
  const valueOf = (id: string) => {
    const picked = answers[id] ?? [];
    const o = other[id]?.trim();
    return [...picked, ...(o ? [o] : [])].join(', ');
  };
  /** The same answer as the client reads it. */
  const shownOf = (q: LinkQuestion) => {
    const picked = (answers[q.i] ?? []).map((o) => optText(q, o));
    const o = other[q.i]?.trim();
    return [...picked, ...(o ? [o] : [])].join(', ');
  };
  const answeredCount = data.q.filter((q) => valueOf(q.i)).length;
  const expired = error === 'expired';

  function toggle(qid: string, opt: string, multi: boolean) {
    setAnswers((cur) => {
      const list = cur[qid] ?? [];
      if (multi) return { ...cur, [qid]: list.includes(opt) ? list.filter((x) => x !== opt) : [...list, opt] };
      return { ...cur, [qid]: list[0] === opt ? [] : [opt] };
    });
  }

  function goTo(n: number) {
    setStep(Math.max(0, Math.min(total, n)));
    window.scrollTo(0, 0);
  }

  async function submit() {
    const p = data!;
    const r: ReplyPayload = { v: 1, b: p.b, r: p.r, n: p.n, at: Date.now(), a: p.q.filter((q) => valueOf(q.i)).map((q) => ({ i: q.i, v: valueOf(q.i).slice(0, 500) })) };
    const encoded = await encodePayload(r);
    const link = linkFor('r', encoded, baseUrl());
    // With the answer relay, the answers reach the freelancer now, sealed (docs/SENDING.md).
    const relayed = p.x ? await postReply(p.x, 'r', encoded) : false;
    // The message is in the language the client read; the English answer is added for the freelancer.
    const lines = p.q
      .filter((q) => valueOf(q.i))
      .map((q, n) => {
        const shown = shownOf(q);
        const english = valueOf(q.i);
        return `${n + 1}. ${qText(q)}\n   → ${shown}${shown !== english ? ` (${english})` : ''}`;
      });
    const message = `${t('ui.msgHeader')}\n\n${lines.join('\n')}\n\n${t('ui.msgOpen')} ${link}`;
    setReply({ link, message, relayed });
    window.scrollTo(0, 0);
  }

  const toggleButton = lang.local && (
    <button className="btn sm ghost lang-toggle" onClick={lang.toggle}>
      {lang.toggleLabel}
    </button>
  );

  if (reply) {
    return (
      <div className="client" lang={lang.english ? 'en' : data.l}>
        <Steps at={3} t={t} />
        <div className="qcard">
          <h1>{reply.relayed ? t('ui.relaySent', { name: data.f || t('ui.theSender') }) : t('ui.readyTitle')}</h1>
          <p>{t(reply.relayed ? 'ui.relaySentBody' : 'ui.readyBody', { name: data.f || t('ui.theSender') })}</p>
          <div className="stack mt">
            <a className="btn wa big" href={whatsappUrl(reply.message)} target="_blank" rel="noopener noreferrer">
              {t('ui.sendWa')}
            </a>
            <button className="btn big" onClick={async () => toast((await copyText(reply.message)) ? t('ui.copied') : t('ui.copyFailed'))}>
              {t('ui.copyAnswers')}
            </button>
          </div>
          <details className="mt">
            <summary className="small">{t('ui.seeMsg')}</summary>
            <pre className="code" style={{ whiteSpace: 'pre-wrap' }}>
              {reply.message}
            </pre>
          </details>
          <button className="btn ghost sm mt" onClick={() => setReply(null)}>
            {t('ui.changeAnswers')}
          </button>
        </div>
      </div>
    );
  }

  // Intro + the current question, or the review list.
  const q = step < total ? data.q[step] : null;
  const picked = q ? answers[q.i] ?? [] : [];

  return (
    <div className="client" lang={lang.english ? 'en' : data.l}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
        <Steps at={q ? 1 : 2} t={t} />
        {toggleButton}
      </div>
      {step === 0 && (
        <>
          <h1>{!lang.english && data.tt ? data.tt : data.t}</h1>
          {data.f && <p className="muted small">{t('ui.from', { name: data.f })}</p>}
          {(data.gl || data.g) && <p>{!lang.english && data.gl ? data.gl : data.g}</p>}
          <p className="small muted">{t('ui.intro', { n: total })}</p>
        </>
      )}
      {error && <div className="notice bad">{expired ? t('ui.expired') : error}</div>}
      <div className="progress" aria-hidden="true">
        <div style={{ width: `${(q ? step / total : 1) * 100}%` }} />
      </div>

      {q ? (
        <div className="qcard mt">
          <div className="qnum">
            {t('ui.qnum', { i: step + 1, n: total })}
            {q.m ? ` · ${t('ui.pickAll')}` : ''}
          </div>
          <h2 id={`q-${q.i}`}>{qText(q)}</h2>
          <div role="group" aria-labelledby={`q-${q.i}`}>
            {q.o.map((o) => (
              <button key={o} type="button" className="answer-opt" aria-pressed={picked.includes(o)} onClick={() => toggle(q.i, o, Boolean(q.m))}>
                {picked.includes(o) ? '✓ ' : ''}
                {optText(q, o)}
              </button>
            ))}
            <input
              className="input mt"
              placeholder={t('ui.other')}
              value={other[q.i] ?? ''}
              maxLength={300}
              aria-label={`${t('ui.other')} ${step + 1}`}
              onChange={(e) => {
                const v = e.target.value;
                setOther((cur) => ({ ...cur, [q.i]: v }));
                if (!q.m && v.trim()) setAnswers((cur) => ({ ...cur, [q.i]: [] }));
              }}
            />
          </div>
          <div className="qnav">
            <button className="btn ghost" onClick={() => goTo(step - 1)} disabled={step === 0}>
              {t('ui.back')}
            </button>
            <span className="grow" />
            {!valueOf(q.i) && (
              <button className="btn ghost" onClick={() => goTo(step + 1)}>
                {t('ui.skip')}
              </button>
            )}
            <button className="btn primary" onClick={() => goTo(step + 1)} disabled={!valueOf(q.i)}>
              {step + 1 === total ? t('ui.reviewAnswers') : t('ui.next')}
            </button>
          </div>
        </div>
      ) : (
        <div className="qcard mt">
          <h2 style={{ marginTop: 0 }}>{t('ui.check')}</h2>
          <ul className="review-list">
            {data.q.map((x, n) => (
              <li key={x.i}>
                <div>
                  <div className="small muted">
                    {n + 1}. {qText(x)}
                  </div>
                  {valueOf(x.i) ? <div className="ans">{shownOf(x)}</div> : <div className="skip">{t('ui.skipped')}</div>}
                </div>
                <button className="btn sm ghost" onClick={() => goTo(n)}>
                  {t('ui.change')}
                </button>
              </li>
            ))}
          </ul>
          <button className="btn primary big mt" style={{ width: '100%' }} disabled={answeredCount === 0 || Boolean(error)} onClick={submit}>
            {t(data.x ? 'ui.sendAnswers' : 'ui.prepare', { a: answeredCount, n: total })}
          </button>
          {answeredCount === 0 && <p className="tiny muted mt">{t('ui.answerOne')}</p>}
        </div>
      )}
      <p className="client-note">{t('ui.noteAnswers')}</p>
    </div>
  );
}
