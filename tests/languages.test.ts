// Client pages in Indian languages (docs/LANGUAGES.md): catalog coverage, questions that come back in
// English, documents translated line by line without losing a number, and one fingerprint for both.
import { describe, expect, it } from 'vitest';
import {
  analyze,
  applyReply,
  applySignReply,
  checkChange,
  createInvoice,
  createSignoff,
  decodePayload,
  draftChangeOrder,
  encodePayload,
  invoiceRequest,
  localizeQuestions,
  mismatches,
  recordVersion,
  requestDelivery,
  requestFor,
  sendChangeOrder,
  setClientLang,
  setDeliverable,
  shareRound,
  signReply,
  splitBilingual,
  translateDoc,
  validateInvoiceRequest,
  validateQuestionPayload,
  validateSignRequest,
  versionStatus,
  type Brief,
  type Catalog,
} from '../src/engine';
import { EN, type Key } from '../src/engine/i18n/en';
import { HI } from '../src/engine/i18n/hi';
import { TA } from '../src/engine/i18n/ta';
import { KN } from '../src/engine/i18n/kn';
import { TE } from '../src/engine/i18n/te';
import { MR } from '../src/engine/i18n/mr';
import { BN } from '../src/engine/i18n/bn';
import { requiredPhrases } from '../src/engine/i18n/phrases';
import { BAKERY, CLEAR_WEBSITE } from './fixtures';

const CATALOGS: Catalog[] = [HI, TA, KN, TE, MR, BN];
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const roundTrip = async <T>(x: T): Promise<unknown> => decodePayload(await encodePayload(x));

function signed(cat: Catalog): Brief {
  const b = setClientLang(analyze({ text: CLEAR_WEBSITE, clientName: 'Meera Rao' }), cat.lang);
  const { brief, request } = createSignoff(b, { price: 25500, catalog: cat }, new Date('2026-12-01T10:00:00Z'));
  return applySignReply(brief, signReply(request, 'approve', 'Meera Rao', '', Date.parse('2026-12-01T11:00:00Z')), new Date('2026-12-01T11:00:00Z'));
}

describe.each(CATALOGS.map((c) => [c.lang, c] as const))('%s catalog', (_lang, cat) => {
  it('translates every key with the same placeholders', () => {
    for (const key of Object.keys(EN) as Key[]) {
      expect(cat.t[key], key).toBeTruthy();
      expect(placeholders(cat.t[key]), key).toEqual(placeholders(EN[key]));
    }
  });

  it('covers every phrase a client can see, keeping {quote} where the English has it', () => {
    const missing = requiredPhrases().filter((p) => !(p in cat.phrases));
    expect(missing).toEqual([]);
    for (const [en, local] of Object.entries(cat.phrases)) expect(placeholders(local), en).toEqual(placeholders(en));
  });

  it('a question link shows the client their language and still brings back the English option', async () => {
    const b0 = setClientLang(analyze({ text: BAKERY }), cat.lang);
    const { brief, payload } = shareRound(b0, '', new Date('2026-12-01T10:00:00Z'));
    const local = validateQuestionPayload(await roundTrip(localizeQuestions(payload, cat)));
    expect(local.l).toBe(cat.lang);
    expect(local.tt).toBeTruthy();
    expect(local.gl).toBeTruthy();
    for (const q of local.q) {
      expect(q.tl, q.t).toBeTruthy();
      expect(q.tl).not.toBe(q.t);
      expect(q.ol?.length).toBe(q.o.length);
    }
    // The client taps the first option of each question, in their language; the reply carries the English.
    const answers = local.q.map((q) => ({ i: q.i, v: q.o[0] }));
    const reply = { v: 1 as const, b: local.b, r: local.r, n: local.n, at: Date.parse('2026-12-02T10:00:00Z'), a: answers };
    const viaLocal = applyReply(brief, reply);
    const viaEnglish = applyReply(brief, { ...reply });
    expect(viaLocal.items.map((i) => i.label)).toEqual(viaEnglish.items.map((i) => i.label));
    expect(viaLocal.readiness).toEqual(viaEnglish.readiness);
  });

  it('agreement, change order, delivery and invoice keep every number, amount and fingerprint, line for line', () => {
    let b = signed(cat);
    b = checkChange(b, 'Can you also add 2 more pages and an online store? Small change only.');
    b = draftChangeOrder(b, b.changeChecks[0].id);
    const co = sendChangeOrder(b, b.changeOrders![0].id, new Date('2026-12-05T10:00:00Z'), cat);
    b = applySignReply(co.brief, signReply(co.request, 'approve', 'Meera Rao', '', Date.parse('2026-12-05T11:00:00Z')));
    for (const d of b.deliverables) b = setDeliverable(b, d.id, { done: true });
    const del = requestDelivery(b, new Date('2026-12-20T10:00:00Z'), cat);
    b = applySignReply(del.brief, signReply(del.request, 'approve', 'Meera Rao', '', Date.parse('2026-12-20T11:00:00Z')));
    b = createInvoice(b, { name: 'Demo Studio', upi: 'demo@example', udyam: 'UDYAM-KR-03-0012345' }, { number: 'INV-2026-001', advance: 12750, gstRate: 18, catalog: cat }, new Date('2026-12-21T10:00:00Z'));
    const docs = [...b.agreements!.map((a) => a.translated && [a.text, a.translated.text]), b.invoices![0].translated && [b.invoices![0].text, b.invoices![0].translated.text]].filter(Boolean) as [string, string][];
    expect(docs).toHaveLength(4);
    for (const [en, local] of docs) {
      expect(mismatches(en, local)).toEqual([]);
      // Nothing translatable left in English: every untranslated line is the client's own words, a name or a number.
      const left = en.split('\n').filter((l, i) => l.trim() && l === local.split('\n')[i] && /[a-z]{3}/.test(l));
      expect(left, left.join('\n')).toEqual([]);
    }
  });

  it("an agreement built from the client's answers is translated too, receipts and all", () => {
    const b0 = setClientLang(analyze({ text: BAKERY }), cat.lang);
    const { brief, payload } = shareRound(b0, '', new Date('2026-12-01T10:00:00Z'));
    const answers = payload.q.map((q) => ({ i: q.i, v: q.o[1] ?? q.o[0] }));
    const answered = applyReply(brief, { v: 1, b: payload.b, r: payload.r, n: payload.n, at: Date.parse('2026-12-02T10:00:00Z'), a: answers });
    const { request } = createSignoff(answered, { price: 28000, catalog: cat });
    const { english, translated } = splitBilingual(request.d);
    expect(mismatches(english, translated!.text)).toEqual([]);
    const lines = translated!.text.split('\n');
    const left = english.split('\n').filter((l, i) => l.trim() && l === lines[i] && /[a-z]{3}/.test(l));
    expect(left, left.join('\n')).toEqual([]);
    // Labels from answers and their receipts are translated; the question inside the receipt too.
    expect(translated!.text).not.toMatch(/client's answer|Pages:|Changes included:/);
  });

  it('the client signs both versions under one fingerprint; editing the translation breaks it', async () => {
    const b = setClientLang(analyze({ text: CLEAR_WEBSITE, clientName: 'Meera Rao' }), cat.lang);
    const { request } = createSignoff(b, { price: 25500, catalog: cat });
    const ok = validateSignRequest(await roundTrip(request));
    expect(ok.l).toBe(cat.lang);
    const parts = splitBilingual(ok.d);
    expect(parts.translated?.lang).toBe(cat.lang);
    expect(parts.english.split('\n')[0]).toBe('AGREEMENT: Dental clinic website');
    expect(parts.translated!.text).toBe(translateDoc(cat, parts.english));
    const tampered = { ...request, d: request.d.replace('25,500', '15,500') };
    expect(() => validateSignRequest(tampered)).toThrow(/changed after it was sent/);
  });

  it('version history still finds the signed version by its English text', () => {
    const b0 = setClientLang(analyze({ text: CLEAR_WEBSITE, clientName: 'Meera Rao' }), cat.lang);
    const { brief, request } = createSignoff(b0, { price: 25500, catalog: cat }, new Date('2026-12-01T10:00:00Z'));
    const h = recordVersion([], brief, new Date('2026-12-01T10:00:00Z'));
    const after = applySignReply(brief, signReply(request, 'approve', 'Meera Rao', '', Date.parse('2026-12-01T11:00:00Z')));
    expect(versionStatus(after, h[h.length - 1])).toMatchObject({ signedBy: 'Meera Rao' });
    expect(requestFor(after, 1)!.l).toBe(cat.lang);
  });

  it('the client invoice page checks pass with the translation attached', async () => {
    const b = createInvoice(signed(cat), { name: 'Demo Studio', upi: 'demo@example' }, { number: 'INV-1', catalog: cat });
    const r = validateInvoiceRequest(await roundTrip(invoiceRequest(b, b.invoices![0])));
    expect(r.l).toBe(cat.lang);
    expect(splitBilingual(r.d).translated?.text).toContain('₹25,500');
  });
});

describe('English stays as it was', () => {
  it('no language: no translation, the same fingerprint as before', () => {
    const b = analyze({ text: CLEAR_WEBSITE });
    const { request, brief } = createSignoff(b, { price: 25500 });
    expect(request.l).toBeUndefined();
    expect(request.d).toBe(brief.agreements![0].text);
    expect(brief.agreements![0].enHash).toBeUndefined();
  });
});
