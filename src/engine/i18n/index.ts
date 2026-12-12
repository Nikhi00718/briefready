// Client pages in Indian languages (docs/LANGUAGES.md, ADR-0013). The freelancer works in English;
// the client reads questions, agreements and invoices in their own language. Rules:
//  1. What travels back is always the English option, so the brief, quote and receipts stay exact.
//  2. Documents are translated line by line; every line keeps its numbers, amounts and the client's
//     own words unchanged, and a line the catalog does not know stays in English (never guessed).
//  3. The English text and its translation are fingerprinted together: the client signs what they read.
// Catalogs are data modules loaded on demand, so the main bundle does not carry six languages.
import type { LinkQuestion, QuestionPayload } from '../links';
import { EN, type Key } from './en';

export type Lang = 'en' | 'hi' | 'ta' | 'kn' | 'te' | 'mr' | 'bn';

export const LANGS: { code: Lang; name: string; english: string }[] = [
  { code: 'en', name: 'English', english: 'English' },
  { code: 'hi', name: 'हिन्दी', english: 'Hindi' },
  { code: 'ta', name: 'தமிழ்', english: 'Tamil' },
  { code: 'kn', name: 'ಕನ್ನಡ', english: 'Kannada' },
  { code: 'te', name: 'తెలుగు', english: 'Telugu' },
  { code: 'mr', name: 'मराठी', english: 'Marathi' },
  { code: 'bn', name: 'বাংলা', english: 'Bengali' },
];

export const isLang = (x: unknown): x is Lang => typeof x === 'string' && LANGS.some((l) => l.code === x);
export const langName = (l: Lang) => LANGS.find((x) => x.code === l)?.name ?? l;
export const langEnglish = (l: Lang) => LANGS.find((x) => x.code === l)?.english ?? l;

export interface Catalog {
  lang: Lang;
  /** 'draft' until a native speaker has reviewed every string (shown to the freelancer, not the client). */
  status: 'draft' | 'reviewed';
  /** Keyed sentences with {placeholders}, same keys as EN. */
  t: Record<Key, string>;
  /** Exact English phrases (question templates, options, labels, exclusions) → translation. */
  phrases: Record<string, string>;
}

/** English needs no catalog: keys map to themselves. */
export const ENGLISH: Catalog = { lang: 'en', status: 'reviewed', t: { ...EN }, phrases: {} };

const LOADERS: Partial<Record<Exclude<Lang, 'en'>, () => Promise<Catalog>>> = {
  hi: () => import('./hi').then((m) => m.HI),
  ta: () => import('./ta').then((m) => m.TA),
  kn: () => import('./kn').then((m) => m.KN),
  te: () => import('./te').then((m) => m.TE),
  mr: () => import('./mr').then((m) => m.MR),
  bn: () => import('./bn').then((m) => m.BN),
};

/** Languages with a catalog in this build. */
export const availableLangs = (): Lang[] => ['en', ...(Object.keys(LOADERS) as Lang[])];

export async function loadCatalog(lang: Lang | undefined): Promise<Catalog> {
  if (!lang || lang === 'en') return ENGLISH;
  const load = LOADERS[lang];
  if (!load) throw new Error(`No translation for ${lang} yet.`);
  return load();
}

/** Fill {placeholders}. Unknown placeholders are left as they are. */
export function fill(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** A keyed sentence in the catalog's language. */
export function tr(cat: Catalog, key: Key, vars?: Record<string, string | number>): string {
  return fill(cat.t[key] ?? EN[key], vars);
}

// ── matching English back to its template ─────────────────────────────────

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface Compiled {
  re: RegExp;
  names: string[];
}
const cache = new Map<string, Compiled>();

const SHAPES: Record<string, string> = {
  amount: '(₹[\\d,]+)',
  range: '(₹[\\d,]+(?: – ₹[\\d,]+)?)',
  n: '(\\d+(?:\\.\\d+)?)',
  i: '(\\d+)',
  date: '(\\d{4}-\\d{2}-\\d{2})',
  sdate: '(\\d{4}-\\d{2}-\\d{2})',
  fp: '([0-9a-f]{12})',
  rate: '(\\d+(?:\\.\\d+)?)',
};

/** Turn an English template into a whole-line regex with one capture per placeholder. */
function compile(template: string): Compiled {
  let c = cache.get(template);
  if (c) return c;
  const names: string[] = [];
  const parts = template.split(/(\{\w+\})/);
  const src = parts
    .map((p, i) => {
      const m = /^\{(\w+)\}$/.exec(p);
      if (!m) return esc(p);
      names.push(m[1]);
      // Typed placeholders match only their own shape, so "Label: value: ₹16,000" splits at the amount.
      if (m[1] in SHAPES) return SHAPES[m[1]];
      // The last placeholder takes the rest of the line; earlier ones are as short as possible.
      return i === parts.length - 2 && parts[parts.length - 1] === '' ? '(.+)' : '(.+?)';
    })
    .join('');
  c = { re: new RegExp(`^${src}$`, 's'), names };
  cache.set(template, c);
  return c;
}

function match(template: string, s: string): Record<string, string> | null {
  const { re, names } = compile(template);
  const m = re.exec(s);
  if (!m) return null;
  return Object.fromEntries(names.map((n, i) => [n, m[i + 1]]));
}

/** An exact phrase, or a phrase template with {quote}/{x} whose filled-in value is kept or translated. */
export function phrase(cat: Catalog, s: string): string | undefined {
  if (cat.lang === 'en') return s;
  if (s in cat.phrases) return cat.phrases[s];
  for (const [en, local] of Object.entries(cat.phrases)) {
    if (!en.includes('{')) continue;
    const vars = match(en, s);
    if (vars) return fill(local, Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, k === 'quote' ? v : (phrase(cat, v) ?? v)])));
  }
  return undefined;
}

/** A value inside a sentence: translated when the catalog knows it (a phrase or a built option), otherwise kept (the client's words or a name). */
const value = (cat: Catalog, s: string): string =>
  phrase(cat, s) ?? keyed(cat, ['opt.yes', 'opt.fixedAt', 'opt.most'], s, (k, v) => (KEEP.has(k) ? v : value(cat, v))) ?? s;

const Q_KEYS: Key[] = ['q.earlier', 'q.lastTime', 'q.planFor', 'q.assumed', 'q.anythingElse', 'q.answered', 'q.wrote', 'q.title'];
const OPT_KEYS: Key[] = ['opt.yes', 'opt.fixedAt', 'opt.most'];
const KEEP = new Set(['quote', 'a', 'b', 'title', 'name', 'amount', 'range', 'date', 'sdate', 'fp', 'n', 'i', 'no', 'rate', 'upi', 'udyam']);

function keyed(cat: Catalog, keys: Key[], s: string, inner: (k: string, v: string) => string): string | undefined {
  for (const key of keys) {
    const vars = match(EN[key], s);
    if (vars) return tr(cat, key, Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, inner(k, v)])));
  }
  return undefined;
}

/** A question as the client should read it; undefined when it cannot be translated faithfully. */
export function translateQuestion(cat: Catalog, text: string): string | undefined {
  if (cat.lang === 'en') return text;
  const quick = match(EN['q.quick'], text);
  if (quick) {
    const inner = translateQuestion(cat, quick.q);
    return inner === undefined ? undefined : tr(cat, 'q.quick', { q: inner });
  }
  return phrase(cat, text) ?? keyed(cat, Q_KEYS, text, (k, v) => (KEEP.has(k) ? v : value(cat, v)));
}

/** An answer option; undefined when unknown (the client then sees the English option). */
export function translateOption(cat: Catalog, text: string): string | undefined {
  if (cat.lang === 'en') return text;
  return phrase(cat, text) ?? keyed(cat, OPT_KEYS, text, (k, v) => (KEEP.has(k) ? v : value(cat, v)));
}

/**
 * Add the client's language to a question link: each question and option gets a translation next to
 * the English one. The reply still carries the English option, so nothing changes for the brief.
 */
export function localizeQuestions(payload: QuestionPayload, cat: Catalog, greeting?: string): QuestionPayload {
  if (cat.lang === 'en') return payload;
  const q: LinkQuestion[] = payload.q.map((x) => {
    const tl = translateQuestion(cat, x.t);
    const ol = x.o.map((o) => translateOption(cat, o) ?? o);
    return { ...x, ...(tl ? { tl } : {}), ...(ol.some((o, i) => o !== x.o[i]) ? { ol } : {}) };
  });
  const tt = translateQuestion(cat, payload.t);
  const gl = greeting ? phrase(cat, greeting) : phrase(cat, payload.g);
  return { ...payload, l: cat.lang, q, ...(tt ? { tt } : {}), ...(gl ? { gl } : {}) };
}

/** The WhatsApp message that carries a question link, in the language the link was made for. */
export function questionsMessageFor(payload: QuestionPayload, link: string, cat: Catalog): string {
  const L = [payload.gl ?? payload.g, ''];
  payload.q.forEach((x, n) => {
    L.push(`${n + 1}. ${x.tl ?? x.t}`);
    const opts = x.ol ?? x.o;
    if (opts.length) L.push(`   ${[...opts, tr(cat, 'msg.other')].map((o, k) => `${String.fromCharCode(97 + k)}) ${o}`).join('  ')}`);
  });
  L.push('', tr(cat, 'msg.tap', { link }));
  return L.join('\n');
}

// ── documents ─────────────────────────────────────────────────────────────

const RECEIPTS: Key[] = ['doc.leftOut', 'doc.proposal', 'doc.memory', 'doc.addedByMe', 'doc.addedByYou', 'doc.yourAnswer', 'doc.clientAnswerQ', 'doc.clientAnswer', 'doc.clientSaid', 'doc.coReceipt', 'doc.dNotYet', 'doc.assumption'];

/** "4 working days", "1 working day", "2.5 working days". */
function days(cat: Catalog, s: string): string {
  if (s === EN['doc.day']) return tr(cat, 'doc.day');
  const v = match(EN['doc.days'], s);
  return v ? tr(cat, 'doc.days', v) : s;
}

/** "Label: value" or a known phrase, with an optional receipt in brackets at the end. */
function item(cat: Catalog, s: string): string {
  // A receipt in brackets at the end; the outermost one, since a receipt can hold a question in brackets.
  for (let at = s.indexOf(' ('); at >= 0; at = s.indexOf(' (', at + 1)) {
    const end = s.slice(at + 1);
    for (const key of RECEIPTS) {
      const vars = match(EN[key], end);
      if (vars) {
        const v = 'q' in vars ? { ...vars, q: translateQuestion(cat, vars.q) ?? vars.q } : vars;
        return `${item(cat, s.slice(0, at))} ${tr(cat, key, v)}`;
      }
    }
  }
  const quoted = /^(.*) (\(".*"\))$/s.exec(s);
  if (quoted) return `${item(cat, quoted[1])} ${quoted[2]}`;
  const known = phrase(cat, s);
  if (known !== undefined) return known;
  const colon = s.indexOf(': ');
  if (colon > 0) {
    const label = phrase(cat, s.slice(0, colon));
    if (label !== undefined) return `${label}: ${value(cat, s.slice(colon + 2))}`;
  }
  return s;
}

const LINE_KEYS: Key[] = [
  'doc.agreement', 'doc.project', 'doc.clientBy', 'doc.fixed', 'doc.estimate', 'doc.perMonth', 'doc.includesCoDays', 'doc.includesCo',
  'doc.coTitle', 'doc.coSigned', 'doc.coUnsigned', 'doc.coAsked', 'doc.coLineDays', 'doc.coLine', 'doc.coTotal', 'doc.coExtra', 'doc.coNewPrice', 'doc.coNewTotal',
  'doc.dTitle', 'doc.dOnSigned', 'doc.dOn', 'doc.dTerms',
  'doc.iTitle', 'doc.iDate', 'doc.iFrom', 'doc.iTo', 'doc.iFor', 'doc.iSubtotal', 'doc.iGst', 'doc.iAdvance', 'doc.iDue', 'doc.iDueBy', 'doc.iPay', 'doc.iMsme', 'doc.iLine',
];
const FIXED: Key[] = ['doc.deliver', 'doc.nothingYet', 'doc.terms', 'doc.noneYet', 'doc.price', 'doc.fence', 'doc.open', 'doc.rule', 'doc.coAdded', 'doc.coRest', 'doc.dWhat', 'doc.dNothing', 'doc.dAccept'];

function lineVar(cat: Catalog, k: string, v: string): string {
  if (KEEP.has(k)) return v;
  if (k === 'days') return days(cat, v);
  if (k === 'type') return value(cat, v);
  if (k === 'by' || k === 'client') return v === EN['doc.notNamed'] ? tr(cat, 'doc.notNamed') : v === EN['doc.iClient'] ? tr(cat, 'doc.iClient') : v;
  if (k === 'label') return invoiceLabel(cat, v);
  if (k === 'from') return keyed(cat, ['doc.iFromAccept'], v, (_k, vv) => vv) ?? (v === EN['doc.iFromDate'] ? tr(cat, 'doc.iFromDate') : v);
  if (k === 'x') return v === EN['doc.iClient'] ? tr(cat, 'doc.iClient') : value(cat, v);
  return v;
}

function invoiceLabel(cat: Catalog, s: string): string {
  if (s === EN['doc.iWork']) return tr(cat, 'doc.iWork');
  const k = keyed(cat, ['doc.iWorkSigned', 'doc.iWorkN'], s, (_k, v) => v);
  if (k) return k;
  const co = match(EN['doc.iCo'], s);
  if (co) return tr(cat, 'doc.iCo', { n: co.n, labels: co.labels.split(', ').map((x) => item(cat, x)).join(', ') });
  return item(cat, s);
}

/** One line of an agreement, change order, delivery note or invoice. */
export function translateLine(cat: Catalog, line: string): string {
  if (cat.lang === 'en' || !line.trim()) return line;
  for (const key of FIXED) if (line === EN[key]) return tr(cat, key);
  const known = keyed(cat, LINE_KEYS, line, (k, v) => lineVar(cat, k, v));
  if (known !== undefined) return known;
  const delivered = /^\[(x| )\] (\d+)\. (.+)$/s.exec(line);
  if (delivered) return `[${delivered[1]}] ${delivered[2]}. ${item(cat, delivered[3])}`;
  const numbered = /^(\d+)\. (.+)$/s.exec(line);
  if (numbered) return `${numbered[1]}. ${item(cat, numbered[2])}`;
  const bullet = /^- (.+)$/s.exec(line);
  if (bullet) return `- ${item(cat, bullet[1])}`;
  return item(cat, line);
}

export function translateDoc(cat: Catalog, text: string): string {
  return text.split('\n').map((l) => translateLine(cat, l)).join('\n');
}

/** The marker line between the English text and its translation. */
export const bilingualMarker = (lang: Lang) => `==== ${langName(lang)} (${langEnglish(lang)}) ====`;

/** English first (the freelancer's record), then the translation; one fingerprint covers both. */
export function composeBilingual(english: string, translated: { lang: Lang; text: string } | undefined): string {
  return translated ? `${english}\n\n${bilingualMarker(translated.lang)}\n\n${translated.text}` : english;
}

/** Split a sent text back into its English and translated parts (for the client page tabs). */
export function splitBilingual(text: string): { english: string; translated?: { lang: Lang; text: string } } {
  for (const l of LANGS) {
    if (l.code === 'en') continue;
    const marker = `\n\n${bilingualMarker(l.code)}\n\n`;
    const at = text.indexOf(marker);
    if (at >= 0) return { english: text.slice(0, at), translated: { lang: l.code, text: text.slice(at + marker.length) } };
  }
  return { english: text };
}

/** Lines where the translation dropped or changed a number, amount, date or fingerprint (should be none). */
export function mismatches(english: string, translated: string): { line: number; missing: string[] }[] {
  const a = english.split('\n');
  const b = translated.split('\n');
  const out: { line: number; missing: string[] }[] = [];
  if (a.length !== b.length) return [{ line: -1, missing: [`line count ${a.length} vs ${b.length}`] }];
  a.forEach((l, i) => {
    // Trailing punctuation belongs to the sentence, not the number ("2006," / "₹25,500.").
    const tokens = (l.match(/₹[\d,]+|\d[\d,.:%/-]*|[0-9a-f]{12}|UDYAM-[A-Z0-9-]+|[\w.-]+@[\w.-]+/g) ?? []).map((t) => t.replace(/[,.:]+$/, ''));
    const missing = tokens.filter((t) => !b[i].includes(t));
    if (missing.length) out.push({ line: i + 1, missing });
  });
  return out;
}

export { EN, type Key };
