// Client-facing answer page (FR-17). No login, no tracking. Questions come from
// the link itself; answers go back as a reply link the client sends.
// One question at a time, with Back / Skip / Next and a review before sending.
import { useEffect, useState } from 'react';
import { decodePayload, encodePayload, isExpired, LinkError, linkFor, validateQuestionPayload, type QuestionPayload, type ReplyPayload } from '../../engine';
import { baseUrl } from '../router';
import { copyText, useToast, whatsappUrl } from '../util';

function Steps({ at }: { at: 1 | 2 | 3 }) {
  const names = ['Answer', 'Review', 'Send back'];
  return (
    <div className="steps-mini" aria-label={`Step ${at} of 3: ${names[at - 1]}`}>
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
  const [reply, setReply] = useState<{ link: string; message: string } | null>(null);
  const [step, setStep] = useState(0); // 0..n-1 = a question, n = review

  useEffect(() => {
    decodePayload(payload)
      .then((raw) => {
        const p = validateQuestionPayload(raw);
        if (isExpired(p)) setError('This answer link has expired. Please ask for a new one.');
        setData(p);
      })
      .catch((e) => setError(e instanceof LinkError ? e.message : 'This link could not be opened.'));
  }, [payload]);

  if (error && !data) {
    return (
      <div className="client card">
        <h1>This link can't be opened</h1>
        <p>{error}</p>
      </div>
    );
  }
  if (!data) return <div className="client muted">Opening…</div>;

  const total = data.q.length;
  const valueOf = (id: string) => {
    const picked = answers[id] ?? [];
    const o = other[id]?.trim();
    return [...picked, ...(o ? [o] : [])].join(', ');
  };
  const answeredCount = data.q.filter((q) => valueOf(q.i)).length;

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
    const link = linkFor('r', await encodePayload(r), baseUrl());
    const lines = p.q.filter((q) => valueOf(q.i)).map((q, n) => `${n + 1}. ${q.t}\n   → ${valueOf(q.i)}`);
    const message = `My answers:\n\n${lines.join('\n')}\n\nOpen to update the brief: ${link}`;
    setReply({ link, message });
    window.scrollTo(0, 0);
  }

  if (reply) {
    return (
      <div className="client">
        <Steps at={3} />
        <div className="qcard">
          <h1>Your answers are ready — send them back</h1>
          <p>
            One last step: they reach {data.f || 'the sender'} only when you send this message. Nothing was saved on any server.
          </p>
          <div className="stack mt">
            <a className="btn wa big" href={whatsappUrl(reply.message)} target="_blank" rel="noopener noreferrer">
              Send on WhatsApp
            </a>
            <button className="btn big" onClick={async () => toast((await copyText(reply.message)) ? 'Copied. Paste it in your chat or email.' : 'Copy failed.')}>
              Copy my answers
            </button>
          </div>
          <details className="mt">
            <summary className="small">See the message</summary>
            <pre className="code" style={{ whiteSpace: 'pre-wrap' }}>
              {reply.message}
            </pre>
          </details>
          <button className="btn ghost sm mt" onClick={() => setReply(null)}>
            ← Change my answers
          </button>
        </div>
      </div>
    );
  }

  // Intro + the current question, or the review list.
  const q = step < total ? data.q[step] : null;
  const picked = q ? answers[q.i] ?? [] : [];

  return (
    <div className="client">
      <Steps at={q ? 1 : 2} />
      {step === 0 && (
        <>
          <h1>{data.t}</h1>
          {data.f && <p className="muted small">From {data.f}</p>}
          {data.g && <p>{data.g}</p>}
          <p className="small muted">
            {total} short question{total === 1 ? '' : 's'}. Skip any you're unsure about. At the end you'll send your answers back in one tap.
          </p>
        </>
      )}
      {error && <div className="notice bad">{error}</div>}
      <div className="progress" aria-hidden="true">
        <div style={{ width: `${(q ? step / total : 1) * 100}%` }} />
      </div>

      {q ? (
        <div className="qcard mt">
          <div className="qnum">
            Question {step + 1} of {total}
            {q.m ? ' · pick all that apply' : ''}
          </div>
          <h2 id={`q-${q.i}`}>{q.t}</h2>
          <div role="group" aria-labelledby={`q-${q.i}`}>
            {q.o.map((o) => (
              <button key={o} type="button" className="answer-opt" aria-pressed={picked.includes(o)} onClick={() => toggle(q.i, o, Boolean(q.m))}>
                {picked.includes(o) ? '✓ ' : ''}
                {o}
              </button>
            ))}
            <input
              className="input mt"
              placeholder="Other — type your answer"
              value={other[q.i] ?? ''}
              maxLength={300}
              aria-label={`Other answer for question ${step + 1}`}
              onChange={(e) => {
                const v = e.target.value;
                setOther((cur) => ({ ...cur, [q.i]: v }));
                if (!q.m && v.trim()) setAnswers((cur) => ({ ...cur, [q.i]: [] }));
              }}
            />
          </div>
          <div className="qnav">
            <button className="btn ghost" onClick={() => goTo(step - 1)} disabled={step === 0}>
              ← Back
            </button>
            <span className="grow" />
            {!valueOf(q.i) && (
              <button className="btn ghost" onClick={() => goTo(step + 1)}>
                Skip
              </button>
            )}
            <button className="btn primary" onClick={() => goTo(step + 1)} disabled={!valueOf(q.i)}>
              {step + 1 === total ? 'Review answers' : 'Next'} →
            </button>
          </div>
        </div>
      ) : (
        <div className="qcard mt">
          <h2 style={{ marginTop: 0 }}>Check your answers</h2>
          <ul className="review-list">
            {data.q.map((x, n) => (
              <li key={x.i}>
                <div>
                  <div className="small muted">
                    {n + 1}. {x.t}
                  </div>
                  {valueOf(x.i) ? <div className="ans">{valueOf(x.i)}</div> : <div className="skip">Skipped</div>}
                </div>
                <button className="btn sm ghost" onClick={() => goTo(n)}>
                  Change
                </button>
              </li>
            ))}
          </ul>
          <button className="btn primary big mt" style={{ width: '100%' }} disabled={answeredCount === 0 || Boolean(error)} onClick={submit}>
            Prepare my answers ({answeredCount} of {total}) →
          </button>
          {answeredCount === 0 && <p className="tiny muted mt">Answer at least one question to continue.</p>}
        </div>
      )}
      <p className="client-note">BriefReady · no account, no tracking. Your answers stay in your browser until you send them.</p>
    </div>
  );
}
