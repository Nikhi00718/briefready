// Live Rupee Quote (docs/QUOTE.md): price books, quote ranges, rupee value of questions, rates.
import { describe, expect, it } from 'vitest';
import {
  analyze,
  applyReply,
  buildQuote,
  changeProjectType,
  PRICE_BOOKS,
  PROJECT_TYPES,
  quoteMessage,
  setRates,
  shareRound,
  template,
  type Brief,
  type ReplyPayload,
} from '../src/engine';
import { loadRates, memoryStorage, saveRates } from '../src/storage/store';
import { runAll } from './agentbench';
import { BAKERY, CLEAR_WEBSITE, HINGLISH_APP, LOGO } from './fixtures';

function answerRound(b: Brief, pick: (slot: string, options: string[]) => string | null): Brief {
  const s = shareRound(b);
  const a: ReplyPayload['a'] = [];
  for (const q of s.payload.q) {
    const slot = s.brief.questions.find((x) => x.id === q.i)!.slot;
    const v = pick(slot, q.o);
    if (v !== null) a.push({ i: q.i, v });
  }
  return applyReply(s.brief, { v: 1, b: s.brief.id, r: s.brief.agent.round, n: s.brief.agent.linkNonce!, at: Date.now(), a });
}

describe('price books match the project templates', () => {
  for (const type of PROJECT_TYPES) {
    const book = PRICE_BOOKS[type];
    const tpl = template(type);
    const rateIds = new Set(book.rates.map((r) => r.id));
    it(`${type}: every priced decision, option and rate exists`, () => {
      expect(rateIds.has('rush')).toBe(true);
      for (const b of book.base) expect(rateIds.has(b.rate), b.rate).toBe(true);
      for (const sp of book.slots) {
        const slot = tpl.slots.find((s) => s.id === sp.slot);
        expect(slot, sp.slot).toBeDefined();
        for (const o of Object.keys(sp.options)) expect(slot!.question.options, `${sp.slot}: ${o}`).toContain(o);
        const effects = [...Object.values(sp.options), ...Object.values(sp.keys ?? {})];
        for (const e of effects) for (const l of [...(e.lines ?? []), ...(e.monthly ?? [])]) expect(rateIds.has(l.rate), l.rate).toBe(true);
        if (sp.defaultKeyRate) expect(rateIds.has(sp.defaultKeyRate)).toBe(true);
      }
      for (const r of book.rates) expect(r.amount).toBeGreaterThanOrEqual(0);
    });
  }
});

describe('quote from the message', () => {
  it('bakery: a range from sample rates, settled features carry their receipts, budget may be exceeded', () => {
    const q = buildQuote(analyze({ text: BAKERY }));
    expect(q.total).toEqual([18000, 70200]);
    const features = q.lines.find((l) => l.slot === 'features')!;
    expect(features.state).toBe('known');
    expect(features.lo).toBe(10000);
    expect(features.receipt).toContain('"online ordering"');
    expect(q.budget?.text).toBe('around ₹25k');
    expect(q.fit).toBe('may-exceed');
    expect(q.drivers[0].rupees).toBeGreaterThan(0);
  });
  it('a clear request gets one exact price that fits its budget', () => {
    const q = buildQuote(analyze({ text: CLEAR_WEBSITE }));
    expect(q.total[0]).toBe(q.total[1]);
    expect(q.total[0]).toBe(25500);
    expect(q.fit).toBe('fits');
    expect(q.drivers.filter((d) => d.rupees > 0)).toEqual([]);
  });
  it('Hinglish app with "50k tak": even the cheapest answers cost more than the budget', () => {
    const q = buildQuote(analyze({ text: HINGLISH_APP }));
    expect(q.budget?.hi).toBe(50000);
    expect(q.total[0]).toBeGreaterThan(50000);
    expect(q.fit).toBe('over');
  });
  it('design: "10 instagram posts" is priced as ten posts', () => {
    const q = buildQuote(analyze({ text: LOGO }));
    const items = q.lines.find((l) => l.slot === 'items')!;
    expect(items.detail.some((d) => d.startsWith('10 × Social media post'))).toBe(true);
    expect(items.lo).toBe(5000 + 10 * 500);
  });
  it('copywriting asked for twice is charged once', () => {
    const b = analyze({ text: 'Need a 3 pages website for my salon. You write the text and handle the photos, I will send nothing. You write the page text too.' });
    const q = buildQuote(b);
    const copyLines = q.lines.filter((l) => l.detail.some((d) => d.includes('copywriting')));
    expect(copyLines.length).toBe(1);
  });
});

describe('the quote narrows as the client answers', () => {
  it('answers never widen the range, the log records each step, and the trace says how it moved', () => {
    let b = analyze({ text: BAKERY });
    const start = buildQuote(b).total;
    b = answerRound(b, (_slot, o) => o[0]);
    const after = buildQuote(b).total;
    expect(after[0]).toBeGreaterThanOrEqual(start[0]);
    expect(after[1]).toBeLessThanOrEqual(start[1]);
    expect(after[1] - after[0]).toBeLessThan(start[1] - start[0]);
    expect(b.quoteLog!.map((l) => l.cause)).toEqual(['message', 'answers']);
    expect(b.trace.some((t) => /Quote moved from/.test(t.text))).toBe(true);
  });
  it('a fixed budget is read as exactly that amount', () => {
    let b = analyze({ text: BAKERY });
    b = answerRound(b, (slot, o) => (slot === 'budget' ? 'Fixed at ₹25k' : o[0]));
    const q = buildQuote(b);
    expect(q.budget).toMatchObject({ lo: 25000, hi: 25000 });
  });
});

describe('rupee value of a question', () => {
  it('equals the expected narrowing of the range and appears in the reason', () => {
    const b = analyze({ text: BAKERY });
    const q = buildQuote(b);
    const pages = q.drivers.find((d) => d.slot === 'pages')!;
    // pages: 1 / 3–5 / 6–10 pages at ₹2k; the expected width after the answer is smaller by this many rupees.
    expect(pages.rupees).toBeGreaterThan(10000);
    const question = b.questions.find((x) => x.slot === 'pages')!;
    expect(question.rupees).toBe(pages.rupees);
    expect(question.reason).toMatch(/could narrow your quote by about ₹/);
    const budget = b.questions.find((x) => x.slot === 'budget')!;
    expect(budget.reason).toMatch(/may run past the budget/);
  });
  it('decisions that do not change the price carry no rupee value', () => {
    const b = analyze({ text: BAKERY });
    expect(b.questions.find((x) => x.slot === 'design')?.rupees).toBeUndefined();
    expect(b.questions.find((x) => x.slot === 'acceptance')?.rupees).toBeUndefined();
  });
  it('prices and reasons never travel to the client in the answer link', () => {
    const s = shareRound(analyze({ text: BAKERY }));
    const json = JSON.stringify(s.payload);
    expect(json).not.toMatch(/narrow your quote|rupees|reason|at stake/);
  });
  it('the rupee term can be switched off (AgentBench comparison) without changing the questions found', () => {
    const on = analyze({ text: BAKERY });
    const off = analyze({ text: BAKERY, agent: { rupee: false } });
    expect(new Set(on.questions.map((q) => q.slot))).toEqual(new Set(off.questions.map((q) => q.slot)));
  });
});

describe('your rates', () => {
  it('changing a rate changes the quote at once; bad values are dropped', () => {
    const b = analyze({ text: CLEAR_WEBSITE });
    const next = setRates(b, { page: 3000, setup: -5, bogus: Number.NaN });
    expect(buildQuote(next).total[0]).toBe(25500 + 5 * 1000);
    expect(next.rates).toEqual({ page: 3000 });
    expect(buildQuote(next).customRates).toBe(true);
    expect(buildQuote(setRates(next, undefined)).total[0]).toBe(25500);
  });
  it('rates are not carried to another project type (the same id means other work)', () => {
    const b = setRates(analyze({ text: BAKERY }), { setup: 1 });
    expect(changeProjectType(b, 'app').rates).toBeUndefined();
    expect(changeProjectType(b, 'app', new Date(), { setup: 9000 }).rates).toEqual({ setup: 9000 });
  });
  it('saved rates survive in storage and corrupt storage is ignored', () => {
    const s = memoryStorage();
    saveRates('website', { page: 2500 }, s);
    expect(loadRates('website', s)).toEqual({ page: 2500 });
    expect(loadRates('app', s)).toBeUndefined();
    s.setItem('briefready.v1.rates', '{"website":{"page":"lots"},"evil":{"x":1}}');
    expect(loadRates('website', s)).toEqual({});
    s.setItem('briefready.v1.rates', 'not json');
    expect(loadRates('website', s)).toBeUndefined();
  });
});

describe('quote message for the client', () => {
  it('states the price, what it is based on with receipts, what is open, and what is not included', () => {
    const msg = quoteMessage(analyze({ text: BAKERY }));
    expect(msg).toMatch(/^Hi! Here is my quote for your website/);
    expect(msg).toContain('Estimate: ₹18k – ₹70.2k');
    expect(msg).toContain('"online ordering"');
    expect(msg).toContain('The final price depends on:');
    expect(msg).toContain('Not included unless we agree:');
  });
  it('a settled brief says "Price", not "Estimate"', () => {
    expect(quoteMessage(analyze({ text: CLEAR_WEBSITE }))).toContain('Price: ₹25.5k');
  });
});

describe('AgentBench with the rupee term', () => {
  for (const split of ['dev', 'heldout'] as const) {
    const s = runAll(split).summaries;
    const rupee = s.find((x) => x.policy.startsWith('v2 + rupee'))!;
    const plain = s.find((x) => x.policy.startsWith('v2 (value'))!;
    it(`${split}: no wrong or falsely settled decisions, and no loss in correctness or quote-readiness`, () => {
      expect(rupee.wrong).toBe(0);
      expect(rupee.falseSettled).toBe(0);
      expect(rupee.correctPct).toBeGreaterThanOrEqual(plain.correctPct);
      expect(rupee.quoteReadyPct).toBeGreaterThanOrEqual(plain.quoteReadyPct);
    });
    it(`${split}: leaves no more of the quote range open after round 1`, () => {
      expect(rupee.rangeLeft1).toBeLessThanOrEqual(plain.rangeLeft1);
    });
  }
});
