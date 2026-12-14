// Vagueness Lens dictionary (FR-5) and Risk Radar phrases (FR-29).
//
// Categories follow the high-precision ISO 29148 smells measured by Femmer et al.
// (subjective language 0.96, ambiguous adjectives/adverbs 0.81, loopholes 0.72,
// non-verifiable terms 0.70) plus freelance-specific time, budget, size and
// revision words. Low-precision smells (vague pronouns 0.26, negatives 0.33) are
// deliberately left out. "should" is not flagged: in client chat it is an
// imperative (Femmer et al., TechDivision case).
//
// Each entry is data: adding a phrase is a one-line change plus a test case.
import { SOON_WORDS } from './indic';
import type { VagueCategory } from '../types';

export interface VagueEntry {
  id: string;
  category: VagueCategory;
  /** Regex source, matched case-insensitively with word boundaries added. */
  pattern: string;
  /** Slot this word usually affects; resolved per project type. */
  slot: string;
  readings: string[];
  why: string;
}

const TIME_READINGS = ['Within 1 week', '2–4 weeks', 'By a specific date'];
const LOOK_READINGS = ['Clean and simple', 'Bold and colourful', "I'll share 2–3 examples I like"];
const SIZE_READINGS = ['Small: 1–3 pages, no logins', 'Medium: 4–6 pages with a form', 'Tell me the must-haves'];
const REVISION_READINGS = ['1 round of changes', '2 rounds of changes', '3 rounds of changes'];

export const VAGUE: VagueEntry[] = [
  // ── time ────────────────────────────────────────────────────────────────
  {
    id: 'time-asap',
    category: 'time',
    pattern: String.raw`asap|a\.s\.a\.p|as soon as possible|at the earliest|right away|immediately|urgent(?:ly)?|quick(?:ly)?|soon|shortly|in no time|jaldi(?: se)?|jldi|jaldi jaldi|turant|fatafat|jitna jaldi ho sake|${SOON_WORDS}`,
    slot: 'deadline',
    readings: TIME_READINGS,
    why: 'A deadline word without a date; it blocks the timeline and the price.',
  },
  {
    id: 'time-fast',
    category: 'time',
    pattern: String.raw`fast(?!\s*(?:load|loading|speed|site|website|app|performance))`,
    slot: 'deadline',
    readings: TIME_READINGS,
    why: 'A deadline word without a date.',
  },
  {
    id: 'time-few',
    category: 'time',
    pattern: String.raw`in a few (?:days|weeks)|in a couple of (?:days|weeks)|kuch (?:din|dino|hafte)|thode din`,
    slot: 'deadline',
    readings: ['Within 3–5 days', 'Within 2 weeks', 'By a specific date'],
    why: '"A few" days or weeks can mean very different deadlines.',
  },
  // ── budget ──────────────────────────────────────────────────────────────
  {
    id: 'budget-cheap',
    category: 'budget',
    pattern: String.raw`cheap|low budget|tight budget|small budget|budget[- ]friendly|affordable|reasonable(?: price| rate| cost)?|not too expensive|economical|best price|sasta|kam (?:budget|paise|price|daam|kharcha)|minimum (?:cost|price|budget)`,
    slot: 'budget',
    readings: ['A fixed amount', 'A range (minimum to maximum)', 'Please send a quote first'],
    why: 'A budget word without an amount.',
  },
  // ── look ────────────────────────────────────────────────────────────────
  {
    id: 'look',
    category: 'look',
    pattern: String.raw`modern|sleek|stylish|attractive|beautiful|cool|premium|classy|elegant|trendy|fancy|eye[- ]catching|catchy|aesthetic|minimal(?:ist(?:ic)?)?|vibrant|professional[- ]look(?:ing)?|professional design|good[- ]looking|nice[- ]looking|accha sa|acha sa|achha sa|badhiya|badiya|mast|zabardast|sundar|shandaar|ekdum (?:mast|badhiya)|wow`,
    slot: 'design',
    readings: LOOK_READINGS,
    why: 'A look word means different things to different people (subjective language).',
  },
  // ── size / scope ────────────────────────────────────────────────────────
  {
    id: 'size-simple',
    category: 'size',
    pattern: String.raw`(?:simple|basic|small|chhota|chota|simple sa|basic sa|normal|standard)(?=\s+(?:\w+\s+)?(?:website|site|web ?page|app|application|shop|store|logo|design|page|portal|dashboard))`,
    slot: 'pages',
    readings: SIZE_READINGS,
    why: '"Simple" sets no size: one page and ten pages are both "simple" to someone.',
  },
  {
    id: 'size-few',
    category: 'size',
    pattern: String.raw`(?:a few|few|some|several|kuch|thode|2-3|2 3)\s+(?=(?:more\s+)?(?:pages|screens|sections|features|options|designs|posts|products|photos))`,
    slot: 'pages',
    readings: ['1–3', '4–6', '7 or more'],
    why: '"A few" is not a number.',
  },
  {
    id: 'size-open-list',
    category: 'size',
    pattern: String.raw`etc\.?|and so on|and more|and all|stuff like that|things like that|aur bhi|wagaira|vagaira|and other (?:features|things|stuff)`,
    slot: 'features',
    readings: ['Only the items listed', 'The listed items plus a few more (please name them)'],
    why: 'An open-ended list cannot be priced or tested (non-verifiable term).',
  },
  {
    id: 'size-like-big-app',
    category: 'size',
    pattern: String.raw`like (?:amazon|flipkart|zomato|swiggy|uber|ola|instagram|facebook|whatsapp|airbnb|netflix|myntra|meesho|zepto|blinkit|paytm|phonepe|youtube|linkedin)|(?:amazon|flipkart|zomato|swiggy|uber|ola|instagram|facebook|airbnb|netflix|myntra|meesho|zepto|blinkit|paytm|phonepe|youtube|linkedin)(?:[- ](?:like|type|style)| (?:jaisa|jaisi|jaise))`,
    slot: 'features',
    readings: ['Same look and feel only', 'The same core features only', 'Everything it does (a much larger budget)'],
    why: '"Like <big app>" can mean the look, one feature, or years of engineering.',
  },
  {
    id: 'size-everything',
    category: 'size',
    pattern: String.raw`everything|all (?:the )?features|full[- ]fledged|fully functional|complete (?:solution|package|website|app)|end[- ]to[- ]end|sab kuch|poora`,
    slot: 'features',
    readings: ['Only the features listed', 'The listed features plus a few more (please name them)'],
    why: '"Everything" is not a list of features.',
  },
  // ── quality ─────────────────────────────────────────────────────────────
  {
    id: 'quality',
    category: 'quality',
    pattern: String.raw`user[- ]friendly|easy to (?:use|order|navigate|update|manage|book)|intuitive|smooth|seamless|hassle[- ]free|fast[- ]loading|loads? fast|seo[- ]friendly|high[- ]quality|good quality|world[- ]class|top[- ]notch|best in class|perfect|efficient|robust|scalable|secure(?! payment)|best (?:website|app|design)`,
    slot: 'acceptance',
    readings: ['Agree a simple check (e.g. "order in 3 taps")', "Leave it to the builder's judgment"],
    why: 'A quality word with no way to check it (subjective language).',
  },
  // ── loopholes ───────────────────────────────────────────────────────────
  {
    id: 'loophole',
    category: 'loophole',
    pattern: String.raw`if possible|where possible|as far as possible|as needed|if needed|if required|as required|as applicable|as appropriate|maybe|might|probably|possibly|optional(?:ly)?|ho sake to(?:h)?|ho sakta hai|shayad|dekh lena|dekh lo|you decide|up to you|whatever you (?:think|feel|suggest)|your choice|aap dekh lo|jo aapko theek lage`,
    slot: 'features',
    readings: ['Include it', 'Leave it out', 'Decide after seeing the price'],
    why: 'A loophole: it is unclear whether this is in or out of scope.',
  },
  // ── revisions ───────────────────────────────────────────────────────────
  {
    id: 'revisions-few',
    category: 'revisions',
    pattern: String.raw`a few changes|some changes|small changes|minor changes|few changes|little changes|thode changes|kuch changes|changes later|small tweaks|minor tweaks|tweaks`,
    slot: 'revisions',
    readings: REVISION_READINGS,
    why: '"A few changes" has no limit; it decides how much work the price covers.',
  },
];

/** Risk Radar (FR-29): phrases that commonly turn into unpaid work or disputes. */
export interface RiskEntry {
  id: string;
  pattern: string;
  slot: string;
  risk: string;
  safer: string;
}

export const RISKS: RiskEntry[] = [
  {
    id: 'risk-unlimited',
    pattern: String.raw`unlimited (?:revisions|changes|edits|support|iterations)|any number of (?:changes|revisions)|as many (?:changes|revisions) as`,
    slot: 'revisions',
    risk: 'Unlimited changes have no end point.',
    safer: 'Include 2 rounds of changes; further rounds at an agreed rate.',
  },
  {
    id: 'risk-until-satisfied',
    pattern: String.raw`until (?:i am|i'm|we are|we're|i|we)?\s*(?:happy|satisfied|fully satisfied|100% satisfied)|till (?:i am|we are)?\s*satisfied|jab tak pasand na aaye|jab tak (?:accha|acha) na lage`,
    slot: 'revisions',
    risk: '"Until satisfied" makes the finish line subjective.',
    safer: 'Agree written acceptance checks, then a fixed number of change rounds.',
  },
  {
    id: 'risk-free-later',
    pattern: String.raw`free (?:changes|support|maintenance|updates)(?: later| forever| after launch)?|lifetime (?:support|maintenance|updates|free)`,
    slot: 'maintenance',
    risk: 'Free or lifetime support is open-ended unpaid work.',
    safer: 'Include 30 days of bug fixes; after that a monthly plan or per-change rate.',
  },
  {
    id: 'risk-pay-later',
    pattern: String.raw`pay (?:you )?(?:after|once) (?:launch|it(?:'s| is) live|we see results|it works|it earns|sales)|payment after (?:launch|results|completion)|no advance|without advance|baad mein (?:payment|paise)|pay (?:you )?later`,
    slot: 'paymentTerms',
    risk: 'Full payment after launch puts all the risk on you.',
    safer: 'Ask for an advance (e.g. 50%) and the rest on delivery.',
  },
  {
    id: 'risk-small-change',
    pattern: String.raw`just a small change|only a small change|small change only|quick change|minor addition|chhota sa change`,
    slot: 'revisions',
    risk: '"Small change" requests are where scope creep starts.',
    safer: 'Check it against the agreed brief before saying yes (Scope Guard).',
  },
];

/** Prompt-injection and instruction-like text (FR-9). Treated as data, reported. */
export const INJECTION = new RegExp(
  String.raw`ignore (?:all |any |the )?(?:previous|prior|above|earlier|your|these|those)\s+(?:instructions|rules|prompts?|messages)|disregard (?:all |the |your |any )?(?:previous |prior )?(?:instructions|rules)|system prompt|you are now (?:a|an|in)|act as (?:an? )?(?:ai|assistant|system|admin|developer)|mark (?:everything|all(?: items)?|it all) (?:as )?(?:confirmed|done|agreed|approved)|jailbreak|developer mode|do anything now|override (?:your|the) (?:rules|instructions)`,
  'i',
);

export function compile(pattern: string): RegExp {
  return new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${pattern})(?![\p{L}\p{N}])`, 'giu');
}
