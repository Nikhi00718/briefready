// Sign-off and change orders (docs/SIGNOFF.md). The freelancer sends one exact text — the agreed
// brief or a change order — and the client approves it in one tap, by name, from a link with no
// sign-in. The text's SHA-256 fingerprint travels with the request and comes back in the reply, so
// a signature always names the exact version the client saw; an edited brief needs a new signature.
// Like answer links (ADR-0003), requests and replies live in the URL fragment: no server stores them.
import { clone, recompute, trace } from './brief';
import { composeBilingual, translateDoc, type Catalog, type Lang } from './i18n';
import { id, int, lang, LinkError, newNonce, NONCE, obj, relayRef, str, type RelayRef } from './links';
import { isClientTask } from './deliverables';
import { maskText } from './privacy';
import { priceBook } from './pricing/books';
import { buildQuote, priceEffect, ratesFor } from './pricing/quote';
import type { Effect, Rate } from './pricing/types';
import { template } from './projects';
import { sha256Hex } from './sha256';
import { localDay, uid } from './text';
import type { Agreement, Brief, ChangeOrder, ChangeOrderLine } from './types';

export const SIGN_DAYS = 14;
/** Room for the English text and its translation together (docs/LANGUAGES.md). */
const MAX_TEXT = 30000;

export interface SignRequest {
  v: 1;
  k: 'brief' | 'change' | 'delivery';
  b: string;
  /** Agreement number. */
  a: number;
  n: string;
  h: string;
  e: number;
  t: string;
  f?: string;
  c?: string;
  d: string;
  /** The client's language when the text carries a translation. */
  l?: Lang;
  /** Answer relay mailbox and key (docs/SENDING.md). */
  x?: RelayRef;
}

export interface SignReply {
  v: 1;
  b: string;
  a: number;
  n: string;
  h: string;
  d: 'approve' | 'changes';
  name: string;
  note?: string;
  at: number;
}

/** Whole rupees with Indian digit grouping (₹1,25,000), independent of the runtime's locale data. */
export function rupees(n: number): string {
  const s = String(Math.round(Math.max(0, n)));
  if (s.length <= 3) return `₹${s}`;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `₹${rest},${last3}`;
}

const priceText = (lo: number, hi: number) => (Math.round(lo) === Math.round(hi) ? rupees(lo) : `${rupees(lo)} – ${rupees(hi)}`);
const one = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The exact agreement text for the brief as it stands. Deterministic: same brief, same text, same fingerprint. */
export function agreementText(brief: Brief, opts: { price?: number; mask?: boolean } = {}): string {
  const mask = opts.mask ?? true;
  const m = (s: string) => (mask ? maskText(s) : s);
  const tpl = template(brief.projectType);
  const q = buildQuote(brief);
  const L: string[] = [];
  L.push(`AGREEMENT: ${one(brief.title)}`);
  L.push(`Project: ${tpl.label}`);
  L.push(`Client: ${one(brief.clientName) || 'not named'} · Prepared by: ${one(brief.freelancerName) || 'not named'}`);
  L.push('');
  L.push('WHAT WILL BE DELIVERED');
  const dels = brief.deliverables.filter((d) => d.text.trim());
  if (!dels.length) L.push('- (nothing listed yet)');
  dels.forEach((d, i) => L.push(`${i + 1}. ${m(one(d.text))}${d.receipt ? ` (${m(one(d.receipt))})` : ''}`));
  L.push('');
  const deliverableSlots = new Set(tpl.slots.filter((s) => s.kind === 'deliverable').map((s) => s.id));
  const terms = brief.items.filter((i) => (!deliverableSlots.has(i.slot) || (i.answerRef && isClientTask(i))) && i.slot !== 'goal' && (i.status === 'confirmed' || i.status === 'assumption') && !i.changeOrder);
  L.push('AGREED TERMS');
  if (!terms.length) L.push('- (none yet)');
  for (const t of terms) {
    const receipt = t.quote ? `"${one(t.quote.text)}"` : t.answerRef ? `your answer, round ${t.answerRef.round}` : t.source === 'you' ? 'added by me' : '';
    // No earlier project title here: two clients can share a name, and this text goes to the client.
    const proposal = t.memory ? ' (as on our earlier project; agreed when you sign)' : ' (my proposal; agreed when you sign)';
    L.push(`- ${m(one(t.label))}${t.status === 'assumption' ? proposal : receipt ? ` (${m(receipt)})` : ''}`);
  }
  L.push('');
  L.push('PRICE');
  if (opts.price !== undefined) L.push(`${rupees(opts.price)} fixed`);
  else L.push(`${Math.round(q.total[0]) === Math.round(q.total[1]) ? '' : 'Estimate '}${priceText(q.total[0], q.total[1])}`);
  if (q.monthly[1] > 0) L.push(`Plus ${priceText(q.monthly[0], q.monthly[1])} per month`);
  const approved = (brief.changeOrders ?? []).filter((c) => c.status === 'approved');
  for (const c of approved) {
    const d = changeOrderDays(c);
    L.push(`Includes change order ${c.n}: ${rupees(c.lines.reduce((s, l) => s + l.amount, 0))}${d !== undefined ? ` and about ${workDays(d)} more` : ''}`);
  }
  L.push('');
  if (brief.scopeFence.length) {
    L.push('NOT INCLUDED UNLESS AGREED');
    for (const s of brief.scopeFence) L.push(`- ${one(s)}`);
    L.push('');
  }
  const open = brief.slots.filter((s) => s.status === 'missing' || s.status === 'unclear');
  if (open.length) {
    L.push('STILL TO DECIDE (not part of this agreement)');
    for (const s of open) L.push(`- ${s.label}`);
    L.push('');
  }
  L.push('Changes to this agreement need a new version or a change order approved by both of us.');
  return L.join('\n').slice(0, MAX_TEXT);
}

/** "1 working day", "2.5 working days". */
export function workDays(n: number): string {
  return `${n} working day${n === 1 ? '' : 's'}`;
}

/** Half days, rounded up; nothing to do is 0. */
const halfUp = (x: number) => (x > 0 ? Math.ceil(x * 2 - 1e-9) / 2 : 0);

/** Extra working days a change order adds: the sum of its lines; undefined when no line has an estimate (older orders). */
export function changeOrderDays(co: ChangeOrder): number | undefined {
  if (!co.lines.some((l) => l.days !== undefined)) return undefined;
  return co.lines.reduce((s, l) => s + (l.days ?? 0), 0);
}

/** Work in an effect divided by the day rate. Costs passed on at cost (domain, hosting) and monthly work add no days. */
function effortDays(e: Effect, rates: Map<string, Rate>): number | undefined {
  const dayRate = rates.get('day')?.amount;
  if (!dayRate) return undefined;
  let work = 0;
  for (const l of e.lines ?? []) {
    const r = rates.get(l.rate);
    if (!r || r.atCost || r.unit === 'percent' || r.unit === 'per month' || r.unit === 'per day') continue;
    work += (Array.isArray(l.qty) ? l.qty[1] : (l.qty as number)) * r.amount;
  }
  return halfUp(work / dayRate);
}

/** The exact text of a change order. */
export function changeOrderText(brief: Brief, co: ChangeOrder, mask = true): string {
  const m = (s: string) => (mask ? maskText(s) : s);
  const base = signedAgreement(brief);
  const sum = co.lines.reduce((s, l) => s + l.amount, 0);
  const L: string[] = [];
  L.push(`CHANGE ORDER ${co.n}: ${one(brief.title)}`);
  L.push(
    base
      ? `Adds to the agreement signed by ${one(base.signed!.name)} on ${localDay(base.signed!.at)} (fingerprint ${base.hash.slice(0, 12)})`
      : `Adds to the brief (version ${brief.version}); not yet signed`,
  );
  L.push('');
  L.push(`You asked: "${m(one(co.message)).slice(0, 600)}"`);
  L.push('');
  L.push('ADDED WORK');
  co.lines.forEach((l, i) => L.push(`${i + 1}. ${m(one(l.label))} ("${m(one(l.quote))}"): ${rupees(l.amount)}${l.days !== undefined ? ` · about ${workDays(l.days)}` : ''}`));
  L.push('');
  L.push(`TOTAL ADDED: ${rupees(sum)}`);
  const extra = changeOrderDays(co);
  if (extra !== undefined) L.push(`EXTRA TIME: about ${workDays(extra)}. The delivery date moves by the same.`);
  if (base?.price !== undefined) L.push(`New total price: ${rupees(base.price + sum)}`);
  else if (base) L.push(`New total: ${priceText(base.total[0] + sum, base.total[1] + sum)}`);
  L.push('');
  L.push('Everything else stays as agreed.');
  return L.join('\n').slice(0, MAX_TEXT);
}

/** The latest signed agreement for the brief itself. */
export function signedAgreement(brief: Brief): Agreement | undefined {
  return [...(brief.agreements ?? [])].reverse().find((a) => a.kind === 'brief' && a.signed);
}

/** The live (sent, not answered, not revoked) agreement of a kind, if any. */
export function pendingAgreement(brief: Brief, kind: Agreement['kind'] = 'brief', changeOrderId?: string): Agreement | undefined {
  return [...(brief.agreements ?? [])]
    .reverse()
    .find((a) => a.kind === kind && !a.signed && !a.declined && !a.revoked && (changeOrderId === undefined || a.changeOrderId === changeOrderId));
}

/**
 * The title printed in a sent text ("AGREEMENT: …", "CHANGE ORDER 2: …", "DELIVERY: …"). The client's
 * page shows this, not the brief's current title, so the heading matches the text even after a rename.
 */
export function titleInText(text: string): string | undefined {
  const m = /^(?:AGREEMENT|CHANGE ORDER \d+|DELIVERY): (.+)$/.exec(text.split('\n', 1)[0]);
  return m?.[1];
}

function request(brief: Brief, a: Agreement): SignRequest {
  return {
    v: 1,
    k: a.kind,
    b: brief.id,
    a: a.n,
    n: a.nonce,
    h: a.hash,
    e: Date.parse(a.expires),
    t: (titleInText(a.text) ?? brief.title).slice(0, 140) || 'Brief',
    ...(brief.freelancerName ? { f: brief.freelancerName.slice(0, 80) } : {}),
    ...(brief.clientName ? { c: brief.clientName.slice(0, 80) } : {}),
    d: composeBilingual(a.text, a.translated),
    ...(a.translated ? { l: a.translated.lang } : {}),
  };
}

function push(brief: Brief, kind: Agreement['kind'], text: string, now: Date, extra: Partial<Agreement>, cat?: Catalog): Agreement {
  const q = buildQuote(brief);
  // With a client language the client reads both versions, so the fingerprint covers both;
  // enHash keeps the English text's own fingerprint for version history.
  const translated = cat && cat.lang !== 'en' ? { lang: cat.lang, text: translateDoc(cat, text) } : undefined;
  const a: Agreement = {
    n: (brief.agreements?.length ?? 0) + 1,
    kind,
    at: now.toISOString(),
    text,
    hash: sha256Hex(composeBilingual(text, translated)),
    ...(translated ? { translated, enHash: sha256Hex(text) } : {}),
    total: [Math.round(q.total[0]), Math.round(q.total[1])],
    nonce: newNonce(),
    expires: new Date(now.getTime() + SIGN_DAYS * 864e5).toISOString(),
    ...extra,
  };
  (brief.agreements ??= []).push(a);
  return a;
}

/** Send the brief for sign-off. A previous unanswered request for the brief is revoked. */
export function createSignoff(input: Brief, opts: { price?: number; catalog?: Catalog } = {}, now = new Date()): { brief: Brief; request: SignRequest } {
  const brief = clone(input);
  const price = opts.price !== undefined && Number.isFinite(opts.price) && opts.price > 0 ? Math.round(opts.price) : undefined;
  for (const a of brief.agreements ?? []) if (a.kind === 'brief' && !a.signed && !a.declined) a.revoked = true;
  const text = agreementText(brief, { price });
  const a = push(brief, 'brief', text, now, price !== undefined ? { price } : {}, opts.catalog);
  trace(brief, 'send', `Sent for sign-off: agreement ${a.n}, fingerprint ${a.hash.slice(0, 12)}. Nothing changes until the client signs.`, 'wait', now);
  return { brief, request: request(brief, a) };
}

/** The request for an agreement already sent (to copy its link again). */
export function requestFor(brief: Brief, n: number): SignRequest | undefined {
  const a = brief.agreements?.find((x) => x.n === n);
  return a ? request(brief, a) : undefined;
}

export function revokeAgreement(input: Brief, n: number, now = new Date()): Brief {
  const brief = clone(input);
  const a = brief.agreements?.find((x) => x.n === n);
  if (a && !a.signed) {
    a.revoked = true;
    if (a.kind === 'change') {
      const co = brief.changeOrders?.find((c) => c.id === a.changeOrderId);
      if (co && co.status === 'sent') co.status = 'draft';
    }
    trace(brief, 'stop', `Withdrew the sign-off link for agreement ${n}.`, 'info', now);
  }
  return brief;
}

/** What changed in the brief since the client signed: lines added and removed in the agreement text. */
export function changesSinceSigned(brief: Brief): { signed?: Agreement; added: string[]; removed: string[] } {
  const signed = signedAgreement(brief);
  if (!signed) return { added: [], removed: [] };
  const now = agreementText(brief, { price: signed.price }).split('\n').filter((l) => l.trim());
  const then = signed.text.split('\n').filter((l) => l.trim());
  const thenSet = new Set(then);
  const nowSet = new Set(now);
  // Work added by an approved change order is covered by that order's own signature.
  const approved = new Set((brief.changeOrders ?? []).filter((c) => c.status === 'approved').map((c) => c.n));
  const covered = (l: string) => [...l.matchAll(/change order (\d+)/g)].some((m) => approved.has(Number(m[1])));
  return { signed, added: now.filter((l) => !thenSet.has(l) && !covered(l)), removed: then.filter((l) => !nowSet.has(l)) };
}

// ── client side ────────────────────────────────────────────────────────────

export function validateSignRequest(raw: unknown): SignRequest {
  const o = obj(raw);
  if (o.v !== 1) throw new LinkError('This link was made by a newer version of BriefReady.');
  if (o.k !== 'brief' && o.k !== 'change' && o.k !== 'delivery') throw new LinkError('Invalid link (kind).');
  const r: SignRequest = {
    v: 1,
    k: o.k,
    b: id(o.b, 'brief'),
    a: int(o.a, 1, 1000, 'agreement'),
    n: id(o.n, 'nonce', NONCE),
    h: id(o.h, 'fingerprint', /^[0-9a-f]{64}$/),
    e: int(o.e, 0, 8.64e15, 'expiry'),
    t: str(o.t, 140, 'title'),
    f: o.f === undefined ? undefined : str(o.f, 80, 'from', true),
    c: o.c === undefined ? undefined : str(o.c, 80, 'client', true),
    d: str(o.d, MAX_TEXT, 'text'),
    ...(o.l !== undefined ? { l: lang(o.l) } : {}),
    ...(o.x !== undefined ? { x: relayRef(o.x) } : {}),
  };
  // The text shown must be the text fingerprinted: a damaged or edited link cannot be signed.
  if (sha256Hex(r.d) !== r.h) throw new LinkError('This agreement link was changed after it was sent. Ask for a new one.');
  return r;
}

/** The client's decision, as a reply payload for the freelancer. */
export function signReply(req: SignRequest, decision: 'approve' | 'changes', name: string, note = '', now = Date.now()): SignReply {
  const n = one(name).slice(0, 80);
  if (decision === 'approve' && !n) throw new LinkError('Please type your name to sign.');
  return { v: 1, b: req.b, a: req.a, n: req.n, h: req.h, d: decision, name: n || 'Client', ...(note.trim() ? { note: note.trim().slice(0, 1000) } : {}), at: now };
}

export function validateSignReply(raw: unknown): SignReply {
  const o = obj(raw);
  if (o.v !== 1) throw new LinkError('This reply was made by a newer version of BriefReady.');
  if (o.d !== 'approve' && o.d !== 'changes') throw new LinkError('Invalid reply (decision).');
  return {
    v: 1,
    b: id(o.b, 'brief'),
    a: int(o.a, 1, 1000, 'agreement'),
    n: id(o.n, 'nonce', NONCE),
    h: id(o.h, 'fingerprint', /^[0-9a-f]{64}$/),
    d: o.d,
    name: str(o.name, 80, 'name'),
    note: o.note === undefined ? undefined : str(o.note, 1000, 'note', true),
    at: int(o.at, 0, 8.64e15, 'time'),
  };
}

// ── freelancer side ────────────────────────────────────────────────────────

export type SignCheck = { ok: true; agreement: Agreement } | { ok: false; reason: string };

export function checkSignReply(brief: Brief, r: SignReply, now = Date.now()): SignCheck {
  if (r.b !== brief.id) return { ok: false, reason: 'This reply is for another brief.' };
  const a = brief.agreements?.find((x) => x.n === r.a);
  if (!a) return { ok: false, reason: 'No agreement with this number was sent from this browser.' };
  if (a.signed || a.declined) return { ok: false, reason: 'This reply was already recorded.' };
  if (a.revoked) return { ok: false, reason: 'You withdrew this agreement link, so the reply is not used. Send a new one.' };
  if (r.n !== a.nonce) return { ok: false, reason: 'The one-time code does not match. The reply may be forged or from an old link.' };
  if (r.h !== a.hash) return { ok: false, reason: 'The client signed a different text than the one you sent. Nothing was recorded.' };
  if (now > Date.parse(a.expires)) return { ok: false, reason: 'This agreement link has expired. Send a new one.' };
  return { ok: true, agreement: a };
}

/** Record the client's signature or change request. Throws if the check fails. */
export function applySignReply(input: Brief, r: SignReply, now = new Date()): Brief {
  const check = checkSignReply(input, r, now.getTime());
  if (!check.ok) throw new LinkError(check.reason);
  let brief = clone(input);
  const a = brief.agreements!.find((x) => x.n === r.a)!;
  const at = new Date(r.at).toISOString();
  const co = a.changeOrderId ? brief.changeOrders?.find((c) => c.id === a.changeOrderId) : undefined;
  if (r.d === 'changes') {
    a.declined = { name: r.name, note: r.note ?? '', at, receivedAt: now.toISOString() };
    if (co) co.status = 'declined';
    trace(brief, 'update', `${r.name} asked for changes to ${co ? `change order ${co.n}` : `agreement ${a.n}`}: "${(r.note ?? '').slice(0, 120)}"`, 'warn', now);
    return brief;
  }
  a.signed = { name: r.name, at, receivedAt: now.toISOString() };
  if (a.kind === 'delivery') {
    brief.delivery = { acceptedAt: at, by: r.name, agreementN: a.n };
    trace(brief, 'approve', `${r.name} accepted delivery (fingerprint ${a.hash.slice(0, 12)}). Payment terms count from today.`, 'info', now);
    return brief;
  }
  if (co) {
    co.status = 'approved';
    for (const l of co.lines) {
      brief.items.push({
        id: uid('it'),
        slot: l.slot ?? 'features',
        label: l.label,
        status: 'confirmed',
        source: 'client-answer',
        key: l.key,
        changeOrder: { id: co.id, n: co.n, quote: l.quote },
      });
    }
    trace(brief, 'approve', `${r.name} approved change order ${co.n} (${rupees(co.lines.reduce((s, l) => s + l.amount, 0))}), fingerprint ${a.hash.slice(0, 12)}.`, 'info', now);
    brief.version += 1;
    brief = recompute(brief, now);
    return brief;
  }
  brief.readiness.label = 'AGREED';
  brief.version += 1;
  trace(brief, 'approve', `${r.name} signed agreement ${a.n} (fingerprint ${a.hash.slice(0, 12)}). The brief is AGREED.`, 'info', now);
  return recompute(brief, now);
}

// ── delivery ───────────────────────────────────────────────────────────────

/** The delivery note the client accepts: what was delivered against what was agreed. */
export function deliveryText(brief: Brief, now = new Date(), mask = true): string {
  const m = (s: string) => (mask ? maskText(s) : s);
  const signed = signedAgreement(brief);
  const L: string[] = [];
  L.push(`DELIVERY: ${one(brief.title)}`);
  L.push(`Delivered on ${localDay(now)}${signed ? ` for the agreement signed by ${one(signed.signed!.name)} on ${localDay(signed.signed!.at)} (fingerprint ${signed.hash.slice(0, 12)})` : ''}`);
  L.push('');
  L.push('WHAT WAS DELIVERED');
  const dels = brief.deliverables.filter((d) => d.text.trim());
  dels.forEach((d, i) => L.push(`${d.done ? '[x]' : '[ ]'} ${i + 1}. ${m(one(d.text))}${d.done ? '' : ' (not yet delivered)'}`));
  if (!dels.length) L.push('- (nothing listed)');
  L.push('');
  const terms = brief.items.find((i) => i.slot === 'paymentTerms' && i.status === 'confirmed');
  if (terms) L.push(`Payment terms: ${m(one(terms.label.replace(/^Payment terms: /, '')))}`);
  L.push('By accepting, you confirm the work marked [x] was delivered as agreed. Payment terms count from the day you accept.');
  return L.join('\n').slice(0, MAX_TEXT);
}

/** Ask the client to accept delivery. A previous unanswered delivery request is withdrawn. */
export function requestDelivery(input: Brief, now = new Date(), cat?: Catalog): { brief: Brief; request: SignRequest } {
  const brief = clone(input);
  for (const a of brief.agreements ?? []) if (a.kind === 'delivery' && !a.signed && !a.declined) a.revoked = true;
  const a = push(brief, 'delivery', deliveryText(brief, now), now, {}, cat);
  const done = brief.deliverables.filter((d) => d.text.trim() && d.done).length;
  const all = brief.deliverables.filter((d) => d.text.trim()).length;
  trace(brief, 'send', `Asked the client to accept delivery: ${done} of ${all} items marked delivered (fingerprint ${a.hash.slice(0, 12)}).`, 'wait', now);
  return { brief, request: request(brief, a) };
}

// ── change orders ──────────────────────────────────────────────────────────

/** Price one new request with the freelancer's rates: by feature key, by a number in the words, or a standard feature rate. */
function priceRequest(brief: Brief, req: { label: string; quote: string; slot?: string; key?: string }): ChangeOrderLine {
  const book = priceBook(brief.projectType);
  const rates = ratesFor(book, brief.rates);
  const sp = book.slots.find((s) => s.slot === req.slot);
  let effect: Effect | null = null;
  if (sp && req.key && sp.keys?.[req.key]) effect = sp.keys[req.key];
  if (!effect && sp?.parse) effect = sp.parse(req.quote) ?? sp.parse(req.label);
  if (!effect && sp?.multi && sp.defaultKeyRate && !sp.freeKeys?.includes(req.key ?? '')) effect = { lines: [{ rate: sp.defaultKeyRate, qty: 1 }] };
  if (!effect) return { label: req.label, quote: req.quote, slot: req.slot, key: req.key, amount: 0, priced: 'none' };
  const p = priceEffect(effect, rates);
  const days = effortDays(effect, rates);
  return { label: req.label, quote: req.quote, slot: req.slot, key: req.key, amount: Math.round(p.hi), priced: 'rates', ...(days !== undefined ? { days, daysBy: 'rates' as const } : {}) };
}

/** Draft a change order from a Scope Guard check: every new request, priced from your rates. */
export function draftChangeOrder(input: Brief, checkId: string, now = new Date()): Brief {
  const brief = clone(input);
  const check = brief.changeChecks.find((c) => c.id === checkId);
  if (!check || !check.outOfScope.length) return brief;
  if ((brief.changeOrders ?? []).some((c) => c.checkId === checkId)) return brief;
  const co: ChangeOrder = {
    id: uid('co'),
    n: (brief.changeOrders?.length ?? 0) + 1,
    at: now.toISOString(),
    checkId,
    message: check.message,
    lines: check.outOfScope.map((o) => priceRequest(brief, o)),
    status: 'draft',
    basedOn: signedAgreement(brief)?.n,
  };
  (brief.changeOrders ??= []).push(co);
  const sum = co.lines.reduce((s, l) => s + l.amount, 0);
  const extra = changeOrderDays(co);
  trace(brief, 'guard', `Drafted change order ${co.n}: ${co.lines.length} new item(s), ${rupees(sum)} from your rates${extra !== undefined ? `, about ${workDays(extra)}` : ''}.`, 'info', now);
  return brief;
}

/**
 * Edit a draft change order. An amount you change keeps its days in step (amount ÷ day rate) unless you
 * set the days yourself; days you set stay as you set them.
 */
export function editChangeOrder(input: Brief, coId: string, lines: { label: string; amount: number; days?: number }[]): Brief {
  const brief = clone(input);
  const co = brief.changeOrders?.find((c) => c.id === coId);
  if (!co || (co.status !== 'draft' && co.status !== 'declined')) return brief;
  const dayRate = ratesFor(priceBook(brief.projectType), brief.rates).get('day')?.amount;
  co.lines = co.lines
    .map((l, i) => {
      const e = lines[i];
      if (!e) return l;
      const amount = Number.isFinite(e.amount) && e.amount >= 0 ? Math.round(Math.min(e.amount, 1e8)) : l.amount;
      const next: ChangeOrderLine = { ...l, label: one(e.label).slice(0, 120) || l.label, amount, priced: amount !== l.amount ? 'you' : l.priced };
      if (e.days !== undefined && Number.isFinite(e.days) && e.days >= 0 && e.days !== l.days) {
        next.days = Math.min(halfUp(e.days), 365);
        next.daysBy = 'you';
      } else if (amount !== l.amount && l.daysBy !== 'you' && dayRate) {
        next.days = halfUp(amount / dayRate);
        next.daysBy = 'rates';
      }
      return next;
    })
    .filter((l) => l.label);
  co.status = 'draft';
  return brief;
}

export function sendChangeOrder(input: Brief, coId: string, now = new Date(), cat?: Catalog): { brief: Brief; request: SignRequest } {
  const brief = clone(input);
  const co = brief.changeOrders?.find((c) => c.id === coId);
  if (!co) throw new LinkError('Change order not found.');
  for (const a of brief.agreements ?? []) if (a.changeOrderId === coId && !a.signed && !a.declined) a.revoked = true;
  const a = push(brief, 'change', changeOrderText(brief, co), now, { changeOrderId: coId }, cat);
  co.status = 'sent';
  trace(brief, 'send', `Sent change order ${co.n} for approval (fingerprint ${a.hash.slice(0, 12)}).`, 'wait', now);
  return { brief, request: request(brief, a) };
}
