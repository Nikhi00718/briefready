// Unit tests for text, privacy, numbers and the Vagueness Lens (FR-4, FR-5, FR-7, FR-8).
import { describe, expect, it } from 'vitest';
import { formatMoney, findMoney, findDurations, numberGuard } from '../src/engine/numbers';
import { applyMask, findPrivate, maskText } from '../src/engine/privacy';
import { cleanInput, findQuote, sentences } from '../src/engine/text';
import { scanRisks, scanVagueness } from '../src/engine/vagueness';
import { detectProjectType } from '../src/engine/detect';
import { BAKERY, HINGLISH_APP, LOGO } from './fixtures';

describe('text', () => {
  it('findQuote ignores case, curly quotes and spacing, and returns the source span', () => {
    const src = 'He said “Online   Ordering” is a must.';
    const span = findQuote(src, '"online ordering"');
    expect(span).not.toBeNull();
    expect(src.slice(span!.start, span!.end)).toBe('Online   Ordering');
  });
  it('findQuote returns null for words not in the message', () => {
    expect(findQuote(BAKERY, 'pay by UPI')).toBeNull();
    expect(findQuote(BAKERY, 'a')).toBeNull();
  });
  it('sentences keep exact offsets', () => {
    for (const s of sentences(BAKERY)) expect(BAKERY.slice(s.span.start, s.span.end)).toBe(s.text);
  });
  it('cleanInput strips control and bidi characters and caps length', () => {
    expect(cleanInput('a‮b\u0007c')).toBe('abc');
    expect(cleanInput('x'.repeat(9000)).length).toBe(8000);
  });
});

describe('Privacy Shield (FR-8)', () => {
  it('finds phones, emails, UPI IDs and links', () => {
    const t = 'Call 98765 43210 or +91-9876543210, mail ravi.bakes@gmail.com, pay ravi@okaxis, see www.ravibakes.in.';
    const kinds = findPrivate(t).map((h) => h.kind);
    expect(kinds).toEqual(['phone', 'phone', 'email', 'upi', 'url']);
    const masked = maskText(t);
    expect(masked).not.toMatch(/98765|ravi\.bakes|okaxis|ravibakes/);
    expect(masked).toContain('[phone 1]');
  });
  it('does not mask money or dates', () => {
    expect(findPrivate('Budget ₹25,000 or 1,50,000 by 12/01/2027')).toHaveLength(0);
  });
  it('applyMask keeps the rest of the text', () => {
    const t = 'mail a@b.com now';
    expect(applyMask(t, findPrivate(t))).toBe('mail [email 1] now');
  });
});

describe('numbers and Number Guard (FR-7)', () => {
  it('parses Indian money formats', () => {
    const v = (s: string) => findMoney(s).map((q) => q.value);
    expect(v('budget around ₹25k')).toEqual([25000]);
    expect(v('Rs. 25,000')).toEqual([25000]);
    expect(v('budget 1.5 lakh')).toEqual([150000]);
    expect(v('budget is 25 hazaar')).toEqual([25000]);
    expect(v('INR 40,000 fixed')).toEqual([40000]);
    expect(v('we have 25k followers')).toEqual([]);
    // A new line is a new message: the word after the break does not describe the amount.
    expect(v('Budget around 30k\nCustomers should pay by UPI')).toEqual([30000]);
    expect(v('budget 30k for 500 customers')).toEqual([30000]);
  });
  it('marks approximators', () => {
    expect(findMoney('around ₹25k')[0].approx).toBe('around');
    expect(findMoney('budget 50k tak')[0].approx).toBe('upper');
    expect(findMoney('under ₹10,000')[0].approx).toBe('upper');
  });
  it('parses durations to days', () => {
    expect(findDurations('within 2 weeks')[0].value).toBe(14);
    expect(findDurations('in 2-3 months')[0].max).toBe(90);
  });
  it('blocks a label whose number is not in the quote', () => {
    expect(numberGuard('Budget ₹30,000', 'around ₹25k').ok).toBe(false);
    expect(numberGuard('5 pages', 'a few pages').ok).toBe(false);
  });
  it('blocks an exact label for an approximate quote, allows a hedged one', () => {
    expect(numberGuard('Budget ₹25,000 fixed', 'around ₹25k').ok).toBe(false);
    expect(numberGuard('Budget around ₹25,000', 'around ₹25k').ok).toBe(true);
  });
  it('accepts equal values in different formats', () => {
    expect(numberGuard('Budget: ₹25,000', 'budget 25k').ok).toBe(true);
    expect(numberGuard('Deadline: 2 weeks', 'within 2 weeks').ok).toBe(true);
  });
  it('formats money the Indian way', () => {
    expect(formatMoney(25000)).toBe('₹25k');
    expect(formatMoney(150000)).toBe('₹1.5 lakh');
  });
});

describe('Vagueness Lens (FR-5)', () => {
  const terms = (t: string) => scanVagueness(t).map((h) => h.term.toLowerCase());
  it('flags the bakery words', () => {
    expect(terms(BAKERY)).toEqual(expect.arrayContaining(['quickly', 'modern']));
  });
  it('flags Hinglish', () => {
    expect(terms(HINGLISH_APP)).toEqual(expect.arrayContaining(['jaldi', 'accha sa']));
  });
  it('a concrete date or duration in the same sentence cancels time vagueness', () => {
    expect(terms('Need it quickly, within 2 weeks.')).not.toContain('quickly');
    expect(terms('Need it soon. Budget 20k.')).toContain('soon');
  });
  it('does not flag "should" (imperative in chat) or plain words', () => {
    expect(terms('It should have a contact form and a gallery.')).toEqual([]);
  });
  it('does not flag "fast loading" as a deadline', () => {
    const hits = scanVagueness('The site must be fast loading.');
    expect(hits.every((h) => h.category !== 'time')).toBe(true);
  });
  it('Risk Radar finds unlimited revisions', () => {
    expect(scanRisks(LOGO).map((r) => r.id)).toContain('risk-unlimited');
  });
});

describe('project type detection (FR-2)', () => {
  it('detects the four types', () => {
    expect(detectProjectType(BAKERY)).toBe('website');
    expect(detectProjectType(HINGLISH_APP)).toBe('app');
    expect(detectProjectType(LOGO)).toBe('design');
    expect(detectProjectType('Please help me organise my research notes into a report.')).toBe('custom');
  });
});

describe('regressions found by BriefBench held-out run', () => {
  it('"around" is not "a round" (word numbers need a word boundary)', () => {
    expect(numberGuard('Budget: around 35 hazaar', 'lagbhag 35 hazaar').ok).toBe(true);
    expect(findDurations('around the week')).toHaveLength(0);
  });
});
