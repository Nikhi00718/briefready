// Live Rupee Quote (docs/QUOTE.md): the price range from the freelancer's own rates, which open
// decisions move it most, and how it narrowed as the client answered. Private to the freelancer;
// the client never sees prices unless the freelancer copies the quote message.
import { useMemo, useState } from 'react';
import { buildQuote, fmtRange, priceBook, quoteMessage, ratesFor, setRates, type Brief, type Quote, type QuoteLine } from '../../engine';
import { saveRates } from '../../storage/store';
import { copyText, useToast, whatsappUrl } from '../util';

const STATE_TAG: Record<QuoteLine['state'], [string, string]> = {
  known: ['confirmed', 'Settled'],
  assumed: ['assumption', 'Assumed'],
  open: ['unclear', 'Open'],
  check: ['missing', 'Check'],
};

const FIT: Record<Quote['fit'], [string, string]> = {
  fits: ['confirmed', 'Fits the budget'],
  'may-exceed': ['unclear', 'May exceed the budget'],
  over: ['risk', 'Over the budget'],
  unknown: ['neutral', 'No budget given'],
};

/** Compact strip for the page header and the Questions tab. */
export function QuoteStrip({ brief, onOpen }: { brief: Brief; onOpen?: () => void }) {
  const q = useMemo(() => buildQuote(brief), [brief]);
  const [cls, text] = FIT[q.fit];
  return (
    <button className="quote-strip" onClick={onOpen} title="Live Rupee Quote: open the quote">
      <span className="quote-strip-label">Quote</span>
      <span className="quote-strip-range">{fmtRange(q.total)}</span>
      {q.budget && <span className={`tag ${cls}`}>{text}</span>}
    </button>
  );
}

function RangeBar({ q, log }: { q: Quote; log: NonNullable<Brief['quoteLog']> }) {
  const max = Math.max(q.total[1], q.budget?.hi ?? 0, ...log.map((l) => l.hi)) * 1.08 || 1;
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  const first = log[0];
  return (
    <div className="qbar" aria-hidden="true">
      {first && (first.lo !== Math.round(q.total[0]) || first.hi !== Math.round(q.total[1])) && (
        <div className="qbar-ghost" style={{ left: pct(first.lo), width: `calc(${pct(first.hi)} - ${pct(first.lo)})` }} />
      )}
      <div className="qbar-band" style={{ left: pct(q.total[0]), width: `max(4px, calc(${pct(q.total[1])} - ${pct(q.total[0])}))` }} />
      {q.budget && (
        <div className="qbar-budget" style={{ left: pct(q.budget.hi) }}>
          <span>budget</span>
        </div>
      )}
    </div>
  );
}

export function QuotePanel({ brief, update, onAsk }: { brief: Brief; update: (b: Brief) => void; onAsk?: () => void }) {
  const toast = useToast();
  const q = useMemo(() => buildQuote(brief), [brief]);
  const [editing, setEditing] = useState(false);
  const book = priceBook(brief.projectType);
  const rates = ratesFor(book, brief.rates);
  const log = brief.quoteLog ?? [];
  const [fitCls, fitText] = FIT[q.fit];
  const drivers = q.drivers.filter((d) => d.rupees > 0);
  const queued = new Set(brief.questions.filter((x) => x.status === 'approved' || x.status === 'sent').map((x) => x.slot));

  function setRate(id: string, value: string) {
    const n = Number(value.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(n)) return;
    update(setRates(brief, { ...(brief.rates ?? {}), [id]: n }));
  }

  async function copyQuote() {
    toast((await copyText(quoteMessage(brief))) ? 'Quote copied. Paste it in WhatsApp or email.' : 'Copy failed.');
  }

  return (
    <div className="quote">
      <section className="card section quote-head">
        <div className="section-head">
          <h2>Live quote</h2>
          <span className="hint">From {q.customRates ? 'your rates' : 'sample rates — set yours below'}. Only you see this.</span>
        </div>
        <div className="quote-total">
          <span className="quote-range">{fmtRange(q.total)}</span>
          {q.monthly[1] > 0 && <span className="muted">+ {fmtRange(q.monthly)} per month</span>}
          <span className={`tag ${fitCls}`}>{fitText}</span>
        </div>
        {q.budget && (
          <p className="small muted">
            Client's budget: "{q.budget.text}" ({fmtRange([q.budget.lo, q.budget.hi])}).
            {q.fit === 'over' && ' Even the cheapest answers cost more: agree a smaller first version or a bigger budget before you start.'}
          </p>
        )}
        <RangeBar q={q} log={log} />
        {log.length > 1 && (
          <ol className="quote-log">
            {log.map((l, i) => (
              <li key={i}>
                <span className="muted small">{l.cause === 'message' ? 'From the message' : `After round ${l.round} answers`}</span> {fmtRange([l.lo, l.hi])}
              </li>
            ))}
            {(log[log.length - 1].lo !== Math.round(q.total[0]) || log[log.length - 1].hi !== Math.round(q.total[1])) && (
              <li>
                <span className="muted small">Now</span> <strong>{fmtRange(q.total)}</strong>
              </li>
            )}
          </ol>
        )}
        <div className="row" style={{ marginTop: '0.75rem', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button className="btn primary sm" onClick={copyQuote}>
            Copy quote for the client
          </button>
          <a className="btn sm" href={whatsappUrl(quoteMessage(brief))} target="_blank" rel="noopener noreferrer">
            Send quote on WhatsApp
          </a>
          <button className="btn sm ghost" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
            {editing ? 'Hide your rates' : 'Set your rates'}
          </button>
        </div>
      </section>

      {drivers.length > 0 && (
        <section className="card section">
          <div className="section-head">
            <h2>What narrows the quote most</h2>
            <span className="hint">Expected rupees removed from the range if the client answers; for the budget, how much of the quote may run past it.</span>
          </div>
          <ul className="drivers">
            {drivers.map((d) => {
              const share = Math.max(4, Math.round((d.rupees / Math.max(1, drivers[0].rupees)) * 100));
              return (
                <li key={d.slot}>
                  <span className="driver-label">{d.label}</span>
                  <span className="driver-bar" aria-hidden="true">
                    <span style={{ width: `${share}%` }} />
                  </span>
                  <span className="driver-amt" title={d.slot === 'budget' ? 'Part of the quote that may run past the budget' : 'Expected narrowing of the quote range'}>
                    {d.slot === 'budget' ? `${fmtRange([d.rupees * 2, d.rupees * 2])} at stake` : fmtRange([d.rupees, d.rupees])}
                  </span>
                  {d.decidesBudget && <span className="tag price">Decides budget fit</span>}
                  {queued.has(d.slot) && <span className="tag blue">In the next round</span>}
                </li>
              );
            })}
          </ul>
          {onAsk && (
            <button className="btn sm" onClick={onAsk}>
              Go to questions →
            </button>
          )}
        </section>
      )}

      <section className="card section">
        <div className="section-head">
          <h2>How the price is built</h2>
          <span className="hint">Every settled line shows the client's words or answer.</span>
        </div>
        <table className="quote-lines">
          <tbody>
            {book.base.map((b) => {
              const r = rates.get(b.rate)!;
              return (
                <tr key={b.rate}>
                  <td>
                    <strong>{r.label}</strong>
                  </td>
                  <td>
                    <span className="tag neutral">Base</span>
                  </td>
                  <td className="amt">{fmtRange([r.amount, r.amount])}</td>
                </tr>
              );
            })}
            {q.lines.map((l) => {
              const [cls, label] = STATE_TAG[l.state];
              const amount =
                l.hi > 0 || l.lo > 0 ? fmtRange([l.lo, l.hi]) : l.monthly[1] > 0 ? `${fmtRange(l.monthly)}/mo` : l.rush[1] > 0 ? `+${l.rush[0] ? q.rushPct : 0}–${q.rushPct}%` : '₹0';
              return (
                <tr key={l.slot}>
                  <td>
                    <strong>{l.label}</strong>
                    {l.receipt && <div className="small receipt">{l.receipt}</div>}
                    {l.detail.length > 0 && (
                      <ul className="small muted detail">
                        {l.detail.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td>
                    <span className={`tag ${cls}`}>{label}</span>
                  </td>
                  <td className="amt">{amount}</td>
                </tr>
              );
            })}
            {q.rush[1] > 0 && (
              <tr>
                <td>
                  <strong>Rush surcharge ({q.rushPct}%)</strong>
                  <div className="small muted">{q.rush[0] > 0 ? 'Deadline is within a week.' : 'Applies only if the deadline is within a week.'}</div>
                </td>
                <td>
                  <span className={`tag ${q.rush[0] > 0 ? 'confirmed' : 'unclear'}`}>{q.rush[0] > 0 ? 'Settled' : 'Open'}</span>
                </td>
                <td className="amt">
                  {fmtRange([q.subtotal[0] * (q.rushPct / 100) * q.rush[0], q.subtotal[1] * (q.rushPct / 100) * q.rush[1]])}
                </td>
              </tr>
            )}
            <tr className="total">
              <td>
                <strong>Total (one-time)</strong>
              </td>
              <td />
              <td className="amt">
                <strong>{fmtRange(q.total)}</strong>
              </td>
            </tr>
          </tbody>
        </table>
        <p className="small muted">Look and feel, payment terms and when the work counts as done do not change this price; they are agreed in the brief.</p>
      </section>

      {editing && (
        <section className="card section" id="rates">
          <div className="section-head">
            <h2>Your rates · {book.type}</h2>
            <span className="hint">Rupees per unit; rush is a percentage. Changes apply to this brief at once.</span>
          </div>
          <div className="rates">
            {book.rates.map((r) => (
              <label key={r.id} className="rate">
                <span>
                  {r.label}
                  <span className="muted small"> · {r.unit === 'percent' ? '%' : r.unit}</span>
                </span>
                <input
                  className="input"
                  inputMode="numeric"
                  value={String(rates.get(r.id)!.amount)}
                  onChange={(e) => setRate(r.id, e.target.value)}
                  aria-label={`${r.label} rate`}
                />
              </label>
            ))}
          </div>
          <div className="row" style={{ gap: '0.5rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
            <button
              className="btn sm primary"
              onClick={() => {
                saveRates(brief.projectType, Object.fromEntries([...rates].map(([k, r]) => [k, r.amount])));
                toast(`Saved as your ${book.type} rates for new briefs (in this browser).`);
              }}
            >
              Save as my rates for new {book.type} briefs
            </button>
            <button
              className="btn sm ghost"
              onClick={() => {
                update(setRates(brief, undefined));
                toast('Back to the sample rates for this brief.');
              }}
            >
              Use sample rates
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
