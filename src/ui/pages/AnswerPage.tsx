// Client-facing answer page (FR-17). No login, no tracking. Questions come from
// the link itself; answers go back as a reply link the client sends.
import { useEffect, useState } from 'react';
import { decodePayload, encodePayload, isExpired, LinkError, linkFor, validateQuestionPayload, type QuestionPayload, type ReplyPayload } from '../../engine';
import { baseUrl } from '../router';
import { copyText, useToast, whatsappUrl } from '../util';

export function AnswerPage({ payload }: { payload: string }) {
  const toast = useToast();
  const [data, setData] = useState<QuestionPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [other, setOther] = useState<Record<string, string>>({});
  const [reply, setReply] = useState<{ link: string; message: string } | null>(null);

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
        <div className="card">
          <h1>Thank you! One last step</h1>
          <p>Send your answers back. They are inside this message only — nothing was saved on any server.</p>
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

  return (
    <div className="client">
      <h1>{data.t}</h1>
      {data.f && <p className="muted small">From {data.f}</p>}
      {data.g && <p>{data.g}</p>}
      {error && <div className="notice bad">{error}</div>}
      <div className="progress" aria-hidden="true">
        <div style={{ width: `${(answeredCount / data.q.length) * 100}%` }} />
      </div>
      <p className="small muted">
        {answeredCount} of {data.q.length} answered · skip any you're unsure about
      </p>
      {data.q.map((q, n) => (
        <fieldset className="q" key={q.i} style={{ border: '1px solid var(--line)' }}>
          <legend className="qtext" style={{ padding: '0 0.3rem' }}>
            {n + 1}. {q.t}
          </legend>
          {q.m && <div className="tiny muted">Pick all that apply.</div>}
          {q.o.map((o) => (
            <button key={o} type="button" className="answer-opt" aria-pressed={(answers[q.i] ?? []).includes(o)} onClick={() => toggle(q.i, o, Boolean(q.m))}>
              {(answers[q.i] ?? []).includes(o) ? '✓ ' : ''}
              {o}
            </button>
          ))}
          <input
            className="input mt"
            placeholder="Other — type your answer"
            value={other[q.i] ?? ''}
            maxLength={300}
            aria-label={`Other answer for question ${n + 1}`}
            onChange={(e) => {
              const v = e.target.value;
              setOther((cur) => ({ ...cur, [q.i]: v }));
              if (!q.m && v.trim()) setAnswers((cur) => ({ ...cur, [q.i]: [] }));
            }}
          />
        </fieldset>
      ))}
      <button className="btn primary big" style={{ width: '100%' }} disabled={answeredCount === 0 || Boolean(error)} onClick={submit}>
        Done — send my answers
      </button>
      <p className="tiny muted mt">BriefReady · no account, no tracking. Your answers stay in your browser until you send them.</p>
    </div>
  );
}
