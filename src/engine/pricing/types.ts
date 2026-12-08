// Live Rupee Quote: data model. A price book per project type turns decisions into
// rupees using the freelancer's own rates. Pure data; no engine state.
import type { ProjectType } from '../types';

/** A quantity: exact, or a range when the decision is still open ("3–5 pages"). */
export type Qty = number | readonly [number, number];

export interface RateLine {
  rate: string;
  qty: Qty;
}

/** What one answer does to the quote. */
export interface Effect {
  /** One-time work. */
  lines?: RateLine[];
  /** Share of the rush surcharge that applies (1 = rush, 0 = none, [0, 1] = not known). */
  rush?: Qty;
  /** Recurring monthly work. */
  monthly?: RateLine[];
}

export interface Rate {
  id: string;
  label: string;
  /** Rupees per unit; for the 'rush' rate, a percentage. */
  amount: number;
  unit: 'each' | 'per page' | 'per post' | 'per month' | 'per day' | 'percent' | 'one-time';
  /** Passed on to the client at cost (domain, hosting). */
  atCost?: boolean;
  /** Counted once per brief even when two decisions ask for it (copywriting, online payments). */
  once?: boolean;
}

export interface SlotPrice {
  slot: string;
  /** Option text (exactly as in the template question) → effect. Options not listed cost nothing. */
  options: Record<string, Effect>;
  /** Feature / lexicon key on an extracted item → effect (multi-select slots, platforms). */
  keys?: Record<string, Effect>;
  /** Rate for a key that has no entry in `keys` (multi-select only); free keys cost nothing. */
  defaultKeyRate?: string;
  freeKeys?: string[];
  /** Free text (a quote or an answer) → effect, for numbers like "5 pages" or "within 4 days". */
  parse?: (text: string) => Effect | null;
  multi?: boolean;
  /** For multi slots: multiply a key's rate by the count in its quote ("10 instagram posts"). */
  countFromQuote?: boolean;
  /** Settled decisions the book cannot read are treated as included in the base work. */
  settledDefault?: 'zero' | 'range';
}

export interface PriceBook {
  type: ProjectType;
  base: RateLine[];
  rates: Rate[];
  slots: SlotPrice[];
}

export type LineState = 'known' | 'assumed' | 'open' | 'check';

export interface QuoteLine {
  slot: string;
  label: string;
  state: LineState;
  lo: number;
  hi: number;
  monthly: [number, number];
  rush: [number, number];
  /** "3–5 × Page (₹2k each)" lines. */
  detail: string[];
  /** The client's words or answer behind a known line. */
  receipt?: string;
}

export interface QuoteDriver {
  slot: string;
  label: string;
  /** Expected narrowing of the quote range (rupees) if the client answers this decision. */
  rupees: number;
  /** Some answers keep the quote within budget and others push it over. */
  decidesBudget: boolean;
}

export type BudgetFit = 'fits' | 'may-exceed' | 'over' | 'unknown';

export interface Quote {
  currency: 'INR';
  base: number;
  lines: QuoteLine[];
  /** Before the rush surcharge. */
  subtotal: [number, number];
  rushPct: number;
  rush: [number, number];
  total: [number, number];
  monthly: [number, number];
  budget?: { lo: number; hi: number; text: string };
  fit: BudgetFit;
  drivers: QuoteDriver[];
  /** Rates that differ from the sample book (the freelancer set them). */
  customRates: boolean;
}
