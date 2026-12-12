// The header's quote strip, kept apart from the Quote tab so the tab can load on demand.
import { useMemo } from 'react';
import { billableLines, buildQuote, fmtRange, rupees, signedAgreement, type Brief, type Quote } from '../../engine';

export const FIT: Record<Quote['fit'], [string, string]> = {
  fits: ['confirmed', 'Fits the budget'],
  'may-exceed': ['unclear', 'May exceed the budget'],
  over: ['risk', 'Over the budget'],
  unknown: ['neutral', 'No budget given'],
};

/** Compact strip for the page header and the Questions tab. */
export function QuoteStrip({ brief, onOpen }: { brief: Brief; onOpen?: () => void }) {
  const q = useMemo(() => buildQuote(brief), [brief]);
  const [cls, text] = FIT[q.fit];
  // Once the client has signed, the agreed price (with approved change orders) replaces the estimate.
  const bill = signedAgreement(brief) ? billableLines(brief) : undefined;
  if (bill && !bill.needsAmount) {
    return (
      <button className="quote-strip" onClick={onOpen} title="The price your client signed, with approved change orders">
        <span className="quote-strip-label">Agreed</span>
        <span className="quote-strip-range">{rupees(bill.lines.reduce((s, l) => s + l.amount, 0))}</span>
        <span className="tag confirmed">Signed</span>
      </button>
    );
  }
  return (
    <button className="quote-strip" onClick={onOpen} title="Live Rupee Quote: open the quote">
      <span className="quote-strip-label">Quote</span>
      <span className="quote-strip-range">{fmtRange(q.total)}</span>
      {q.budget && <span className={`tag ${cls}`}>{text}</span>}
    </button>
  );
}
