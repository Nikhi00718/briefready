// Clarify Agent panel (FR-12 … FR-21): review, edit and approve the round,
// share it as a one-tap link or chat text, then apply the client's reply.
import { useState } from 'react';
import {
  addQuestion,
  applyReply,
  checkReply,
  critique,
  decodePayload,
  editQuestion,
  extractPayload,
  fmtRange,
  LinkError,
  resumeAgent,
  revokeLink,
  setQuestionSelected,
  shareRound,
  skipQuestion,
  stopAgent,
  validateReplyPayload,
  type Brief,
  type Question,
} from '../../engine';
import { LanguagePicker, questionShare } from '../lang';
import { EmailButton } from './EmailButton';
import { copyText, Modal, priorityOf, recordChange, useToast, whatsappUrl } from '../util';

type Update = (b: Brief) => void;

const STATE_TEXT: Record<Brief['agent']['state'], string> = {
  'awaiting-approval': 'Waiting for your OK — review the questions, then share.',
  'awaiting-client': 'Shared. Waiting for the client to answer.',
  ready: 'Every decision is settled. The brief is ready.',
  'round-limit': 'Three rounds done, so the client is not nagged. Settle the rest yourself.',
  stopped: 'Stopped by you. No more questions will be planned.',
  'quote-ready': 'Enough is settled to send a quote. What is left is low-impact or yours to propose.',
};

function QuestionCard({ brief, q, update, n }: { brief: Brief; q: Question; update: Update; n: number }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(q.text);
  const [opts, setOpts] = useState(q.options.join('\n'));
  const editable = q.status === 'approved' || q.status === 'proposed';
  const issues = critique(q.text, q.options);
  const selected = q.status === 'approved';

  return (
    <div className={`q ${selected ? 'selected' : ''} ${q.status === 'proposed' ? 'off' : ''}`}>
      <div className="qhead">
        {editable && (
          <input
            type="checkbox"
            checked={selected}
            aria-label={`Include question ${n} in this round`}
            onChange={(e) => update(setQuestionSelected(brief, q.id, e.target.checked))}
          />
        )}
        <div className="qtext">
          {n}. {q.text}
        </div>
        {q.rupees ? (
          <span className="tag price rupee" title="Live Rupee Quote: how much this answer is expected to narrow your quote range">
            {q.slot === 'budget' ? `${fmtRange([q.rupees * 2, q.rupees * 2])} at stake` : `±${fmtRange([q.rupees, q.rupees])}`}
          </span>
        ) : null}
        <span className={`tag ${priorityOf(q).tone}`}>{priorityOf(q).label}</span>
      </div>
      {editing ? (
        <form
          className="stack mt"
          onSubmit={(e) => {
            e.preventDefault();
            const { brief: next, issues: found } = editQuestion(brief, q.id, { text, options: opts.split('\n') });
            update(next);
            setEditing(false);
            toast(found.length ? `Saved. Question Critic: ${found[0].message}` : 'Saved. Question Critic found no problems.');
          }}
        >
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} aria-label="Question" />
          <textarea className="textarea" value={opts} onChange={(e) => setOpts(e.target.value)} rows={4} aria-label="Options, one per line" />
          <div className="row">
            <button className="btn sm primary">Save</button>
            <button type="button" className="btn sm" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <span className="tiny muted">One option per line. "Other" is always added for the client.</span>
          </div>
        </form>
      ) : (
        <div className="opts">
          {q.options.map((o) => (
            <span className="opt" key={o}>
              {o}
            </span>
          ))}
          <span className="opt">Other…</span>
          {q.multi && <span className="tiny muted">pick several</span>}
        </div>
      )}
      <div className="row mt small">
        <span className="why grow">
          Why: {q.why}
          {q.reason && <span className="tiny muted" style={{ display: 'block' }}>Chosen because: {q.reason}</span>}
        </span>
        {editable && !editing && (
          <>
            <button className="btn sm ghost" onClick={() => setEditing(true)}>
              Edit
            </button>
            <button className="btn sm ghost danger" onClick={() => update(skipQuestion(brief, q.id))}>
              Don't ask
            </button>
          </>
        )}
        {q.status === 'sent' && <span className="tag blue">Sent · round {q.round}</span>}
      </div>
      {editable && issues.length > 0 && <div className="critic">Question Critic: {issues.map((i) => i.message).join(' ')}</div>}
      {q.slot !== 'goal' && (
        <details className="mt">
          <summary className="tiny">Why it ranks here</summary>
          <p className="tiny muted" style={{ margin: '0.3rem 0 0' }}>
            Score {q.score} = impact {q.scoreParts.blocks} × information gain {q.scoreParts.openness} bits × (1 + 0.5 × {q.scoreParts.dependents} open follow-ups).
          </p>
        </details>
      )}
    </div>
  );
}

export function AgentPanel({ brief, update }: { brief: Brief; update: Update }) {
  const toast = useToast();
  const [share, setShare] = useState<{ link: string; message: string } | null>(null);
  const [reply, setReply] = useState('');
  const [replyError, setReplyError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newQ, setNewQ] = useState('');
  const [newOpts, setNewOpts] = useState('');
  const [showAll, setShowAll] = useState(false);

  const pending = brief.questions.filter((q) => q.status === 'approved' || q.status === 'proposed');
  const sent = brief.questions.filter((q) => q.status === 'sent');
  const answered = brief.questions.filter((q) => q.status === 'answered');
  const selectedCount = pending.filter((q) => q.status === 'approved').length;
  const visible = showAll ? pending : pending.slice(0, Math.max(selectedCount, 5) + 2);
  const state = brief.agent.state;

  async function doShare() {
    try {
      const { brief: next, payload } = shareRound(brief);
      const qs = next.questions.filter((q) => q.status === 'sent' && q.round === next.agent.round);
      // In the client's language when the brief has one; their answers still come back in English.
      const shared = await questionShare(next, payload, qs);
      update(next);
      setShare(shared);
    } catch (e) {
      toast((e as Error).message);
    }
  }

  async function applyPasted() {
    setReplyError(null);
    const payload = extractPayload(reply, 'r');
    if (!payload) {
      setReplyError('Paste the reply link the client sent back (it contains "#/r/").');
      return;
    }
    try {
      const parsed = validateReplyPayload(await decodePayload(payload));
      const check = checkReply(brief, parsed);
      if (!check.ok) {
        setReplyError(check.reason ?? 'This reply cannot be applied.');
        return;
      }
      const next = applyReply(brief, parsed);
      recordChange(brief.id, check.matched.length, brief.readiness, next.readiness);
      update(next);
      setReply('');
      toast(`Applied ${check.matched.length} answer(s). The brief is updated.`);
    } catch (e) {
      setReplyError(e instanceof LinkError ? e.message : 'This reply link is damaged.');
    }
  }

  return (
    <section className="card section" id="questions">
      <div className="section-head">
        <h2>Questions for the client</h2>
        <span className="hint">
          Clarify Agent · round {Math.min(brief.agent.round + (state === 'awaiting-approval' ? 1 : 0), brief.agent.maxRounds)} of {brief.agent.maxRounds} · at most{' '}
          {brief.agent.perRound} per round
        </span>
      </div>
      <LanguagePicker brief={brief} update={update} />
      <div className="agent-state" role="status">
        <strong>{state === 'awaiting-approval' ? 'Your OK needed' : state === 'awaiting-client' ? 'Waiting' : state === 'ready' ? 'Ready' : state === 'quote-ready' ? 'Ready to quote' : state === 'stopped' ? 'Stopped' : 'Round limit'}</strong>
        <span className="grow">{STATE_TEXT[state]}</span>
        {state === 'stopped' || state === 'round-limit' ? (
          <button className="btn sm" onClick={() => update(resumeAgent(brief))} disabled={state === 'round-limit'}>
            Resume
          </button>
        ) : (
          state !== 'ready' && (
            <button className="btn sm" onClick={() => update(stopAgent(brief))}>
              Stop agent
            </button>
          )
        )}
      </div>

      {state === 'awaiting-client' && (
        <div className="stack">
          {sent.map((q, k) => (
            <QuestionCard key={q.id} brief={brief} q={q} update={update} n={k + 1} />
          ))}
          <label className="field">
            Paste the client's reply link
            <div className="row">
              <input className="input grow" style={{ width: 'auto' }} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="https://…/#/r/z.…" />
              <button className="btn primary" onClick={applyPasted} disabled={!reply.trim()}>
                Apply answers
              </button>
            </div>
          </label>
          {replyError && <div className="notice bad small">{replyError}</div>}
          <div className="row">
            <button className="btn sm" onClick={doShare}>
              Show the link again
            </button>
            <button
              className="btn sm ghost danger"
              onClick={() => {
                update(revokeLink(brief));
                toast('Link revoked. Replies to it will be refused.');
              }}
            >
              Revoke link
            </button>
            <span className="tiny muted">Link expires {brief.agent.linkExpires ? new Date(brief.agent.linkExpires).toLocaleDateString() : ''}.</span>
          </div>
        </div>
      )}

      {(state === 'awaiting-approval' || state === 'stopped' || state === 'round-limit' || ((state === 'ready' || state === 'quote-ready') && pending.length > 0)) && (
        <>
          {pending.length === 0 && <p className="muted small">No open questions.</p>}
          {visible.map((q, k) => (
            <QuestionCard key={q.id} brief={brief} q={q} update={update} n={k + 1} />
          ))}
          {pending.length > visible.length && (
            <button className="btn ghost sm" onClick={() => setShowAll(true)}>
              Show {pending.length - visible.length} more
            </button>
          )}
          {adding ? (
            <form
              className="stack mt"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newQ.trim()) return;
                update(addQuestion(brief, newQ.trim(), newOpts.split('\n')));
                setNewQ('');
                setNewOpts('');
                setAdding(false);
              }}
            >
              <input className="input" placeholder="Your question" value={newQ} onChange={(e) => setNewQ(e.target.value)} maxLength={300} autoFocus />
              <textarea className="textarea" placeholder="Options, one per line (optional)" value={newOpts} onChange={(e) => setNewOpts(e.target.value)} rows={3} />
              <div className="row">
                <button className="btn primary sm">Add question</button>
                <button type="button" className="btn sm" onClick={() => setAdding(false)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            state === 'awaiting-approval' && (
              <button className="btn ghost sm" onClick={() => setAdding(true)}>
                + Add your own question
              </button>
            )
          )}
          {state === 'awaiting-approval' && (
            <div className="row mt">
              <button className="btn primary big" onClick={doShare} disabled={selectedCount === 0}>
                Share {selectedCount} question{selectedCount === 1 ? '' : 's'} with the client →
              </button>
              <span className="small muted">Creates a one-tap answer link. You send it yourself; nothing is sent automatically.</span>
            </div>
          )}
        </>
      )}

      {answered.length > 0 && (
        <details className="mt">
          <summary className="small">Answered questions ({answered.length}) — never asked again</summary>
          <ul className="small">
            {answered.map((q) => (
              <li key={q.id}>
                {q.text} → <strong>{q.answer}</strong>
              </li>
            ))}
          </ul>
        </details>
      )}

      {share && (
        <Modal title={`Round ${brief.agent.round} is ready — now send it`} onClose={() => setShare(null)}>
          <p className="small">
            Nothing has been sent yet. Send this link to the client yourself. They tap their answers (no login); with the answer relay on, the answers come back here by themselves, sealed so only you can read them.
          </p>
          <div className="share-link">
            <input className="input grow" readOnly value={share.link} aria-label="Answer link" onFocus={(e) => e.currentTarget.select()} />
            <button className="btn primary" onClick={async () => toast((await copyText(share.link)) ? 'Link copied.' : 'Copy failed — select the link and copy it.')}>
              Copy link
            </button>
          </div>
          <div className="row mt">
            <a className="btn wa" href={whatsappUrl(share.message)} target="_blank" rel="noopener noreferrer">
              Send on WhatsApp
            </a>
            <button className="btn" onClick={async () => toast((await copyText(share.message)) ? 'Message copied.' : 'Copy failed.')}>
              Copy as a message
            </button>
            <EmailButton className="btn" brief={brief} subject={`A few quick questions about "${brief.title}"`} body={share.message} kind={`questions round ${brief.agent.round}`} onSent={update} />
            <a className="btn ghost" href={share.link} target="_blank" rel="noopener noreferrer">
              Preview client page
            </a>
          </div>
          <details className="mt">
            <summary className="small">Message text and technical details</summary>
            <pre className="code" style={{ whiteSpace: 'pre-wrap' }}>
              {share.message}
            </pre>
            <p className="tiny muted">The questions travel inside the link after the "#", which browsers never send to a server. If the client's answers come back by themselves, they are sealed in the client's browser and only yours can open them.</p>
          </details>
        </Modal>
      )}
    </section>
  );
}
