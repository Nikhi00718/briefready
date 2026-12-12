// The header's quote strip, kept apart from the Quote tab so the tab can load on demand.
import { useMemo } from 'react';
import { buildQuote, fmtRange, type Brief, type Quote } from '../../engine';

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
  return (
    <button className="quote-strip" onClick={onOpen} title="Live Rupee Quote: open the quote">
      <span className="quote-strip-label">Quote</span>
      <span className="quote-strip-range">{fmtRange(q.total)}</span>
      {q.budget && <span className={`tag ${cls}`}>{text}</span>}
    </button>
  );
}
