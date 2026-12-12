// Core data model for BriefReady. Everything in src/engine is pure TypeScript:
// no DOM, no network, no storage. The UI, the optional AI layer and the
// storage layer all talk to the engine through these types.
import type { Lang } from './i18n';
import type { InputSource } from './sources';

export type ProjectType = 'website' | 'app' | 'design' | 'custom';

/** confirmed: the client said it plainly (has a quote or a client answer).
 *  unclear: the client said it, but in words that allow more than one reading.
 *  missing: a decision the project needs that the client never mentioned.
 *  assumption: added or decided by the freelancer, not yet confirmed by the client.
 *  blocked: proposed (usually by the AI) but rejected by Quote Lock or Number Guard. */
export type Status = 'confirmed' | 'unclear' | 'missing' | 'assumption' | 'blocked';

export type Impact = 'price' | 'timeline' | 'scope' | 'design' | 'content' | 'tech' | 'legal';

/** 'agent' = a standard term the Clarify Agent proposed; always an assumption until the client confirms. */
export type ItemSource = 'rules' | 'ai' | 'client-answer' | 'you' | 'agent';

export interface Span {
  start: number;
  end: number;
}

/** A receipt: an exact substring of the client's message and where it sits. */
export interface Quote {
  text: string;
  span: Span;
}

export type VagueCategory =
  | 'time'
  | 'budget'
  | 'look'
  | 'size'
  | 'quality'
  | 'loophole'
  | 'revisions'
  | 'risk';

export interface VagueHit {
  term: string;
  category: VagueCategory;
  span: Span;
  readings: string[];
  slot?: string;
}

export interface BriefItem {
  id: string;
  slot: string;
  label: string;
  status: Status;
  source: ItemSource;
  quote?: Quote;
  /** Possible readings of an unclear phrase ("quickly" could mean ...). */
  readings?: string[];
  /** Short machine-readable reason, e.g. why Quote Lock blocked it. */
  note?: string;
  /** For client answers: which question and round produced this item. */
  answerRef?: { questionId: string; round: number; answer: string };
  /** Feature key from the lexicon, used to dedupe and to drive follow-ups. */
  key?: string;
  /** True when the freelancer edited this item by hand. */
  edited?: boolean;
  /** Added by a change order the client approved (receipt: their words in the later message). */
  changeOrder?: { id: string; n: number; quote: string };
  /** Proposed from client memory (docs/CLIENTS.md): agreed with this client in an earlier brief. */
  memory?: { briefId: string; title: string; receipt: string };
}

export type SlotStatus = 'settled' | 'unclear' | 'missing' | 'assumed';

export interface SlotState {
  id: string;
  label: string;
  status: SlotStatus;
  impacts: Impact[];
  itemIds: string[];
}

export type QuestionStatus = 'proposed' | 'approved' | 'sent' | 'answered' | 'skipped';

export interface Question {
  id: string;
  slot: string;
  text: string;
  options: string[];
  multi: boolean;
  why: string;
  impacts: Impact[];
  score: number;
  scoreParts: { blocks: number; openness: number; dependents: number };
  status: QuestionStatus;
  round?: number;
  answer?: string;
  /** The client's own vague words this question asks about, if any. */
  about?: string;
  /** v2: what this question does — decide an open decision, confirm a proposed standard term,
   *  resolve a conflict between answer and message, or follow up a vague answer. */
  kind?: 'decide' | 'confirm' | 'conflict' | 'followup';
  /** v2: one-line explanation of why the agent chose it. */
  reason?: string;
  /** Live Rupee Quote: expected narrowing of the quote range if the client answers (rupees). */
  rupees?: number;
  /** Some answers keep the quote within the client's budget and others push it over. */
  decidesBudget?: boolean;
  /** True when the freelancer changed the wording or options. */
  edited?: boolean;
}

export interface Deliverable {
  id: string;
  text: string;
  done: boolean;
  /** Human readable receipt: the client's words or "answer 2, round 1". */
  receipt?: string;
  fromItemId?: string;
  auto: boolean;
}

export type TraceStepKind =
  | 'read'
  | 'mask'
  | 'extract'
  | 'ai'
  | 'verify'
  | 'plan'
  | 'draft'
  | 'approve'
  | 'send'
  | 'update'
  | 'stop'
  | 'guard';

export interface TraceStep {
  at: string;
  step: TraceStepKind;
  text: string;
  level: 'info' | 'warn' | 'block' | 'wait';
}

export interface DecisionEntry {
  id: string;
  slot: string;
  questionId: string;
  question: string;
  answer: string;
  round: number;
  at: string;
  by: 'client' | 'you';
}

export interface PrivacyHit {
  kind: 'email' | 'phone' | 'url' | 'upi' | 'id-number';
  span: Span;
  token: string;
}

export type AgentState =
  | 'awaiting-approval'
  | 'awaiting-client'
  | 'ready'
  | 'round-limit'
  | 'stopped'
  /** v2: every price-affecting decision is settled; remaining ones are yours or low-impact. */
  | 'quote-ready';

export interface AgentStatus {
  round: number;
  maxRounds: number;
  perRound: number;
  state: AgentState;
  /** Nonce of the live answer link; replies must carry it. Cleared on revoke. */
  linkNonce?: string;
  linkExpires?: string;
  /** Agent generation: 1 = Round 2 behaviour, 2 = value-of-information agent (docs/AGENT.md). Missing = 1. */
  version?: 1 | 2;
  /** Question ordering policy. 'score' in the product; others exist for AgentBench comparisons. */
  order?: 'score' | 'template' | 'random';
  /** Seed for the 'random' order (benchmark only). */
  seed?: number;
  /** v2: add the rupee value of an answer to a question's score (docs/QUOTE.md). Missing = on. */
  rupee?: boolean;
}

export interface RiskFinding {
  id: string;
  term: string;
  span: Span;
  slot: string;
  risk: string;
  safer: string;
}

/** Scope Guard (FR-28): a later client message checked against the agreed brief. */
export interface ChangeCheck {
  id: string;
  at: string;
  message: string;
  /** Requests found in the new message that the brief already covers. */
  inScope: { label: string; quote: string; matchedItem: string }[];
  /** Requests that are new work. */
  outOfScope: { label: string; quote: string; slot?: string; key?: string }[];
  /** Vague or risky words in the new message ("small change only"). */
  flags: string[];
  reply: string;
}

/** One email approved with a passkey and sent from the freelancer's Gmail or opened in their mail app: what, to whom, and the fingerprint the passkey signed. */
export interface SentEmail {
  at: string;
  to: string;
  subject: string;
  /** SHA-256 of recipient, subject and body: the passkey challenge. */
  fingerprint: string;
  /** What it was for (questions round, agreement, reminder…). */
  kind: string;
  /** 'mail-app': approved and opened in the freelancer's mail app; whether it was sent is not known. */
  via?: 'gmail' | 'mail-app';
}

export interface NotWanted {
  label: string;
  key: string;
  quote: { text: string; span: Span };
}

export interface Brief {
  /** Schema version of the stored object. */
  schema: 1;
  id: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  title: string;
  projectType: ProjectType;
  detectedType: ProjectType;
  original: string;
  masked: string;
  privacy: PrivacyHit[];
  vague: VagueHit[];
  risks: RiskFinding[];
  /** Hidden slots switched on by extraction or answers (e.g. payment account). */
  activated: string[];
  /** Slots removed from the plan by an answer (e.g. store account for a web-only app). */
  pruned: string[];
  /** Feature keys found in the message (drive applicability). */
  featureKeys: string[];
  /** Deliverable lines implied by answers ("you write the text" → copywriting). */
  impliedDeliverables: { text: string; receipt: string }[];
  scopeFenceEdited: boolean;
  changeChecks: ChangeCheck[];
  items: BriefItem[];
  slots: SlotState[];
  questions: Question[];
  deliverables: Deliverable[];
  scopeFence: string[];
  /** Things the client named only to rule them out ("no blog please"), with their words. */
  notWanted?: NotWanted[];
  decisions: DecisionEntry[];
  trace: TraceStep[];
  agent: AgentStatus;
  readiness: { settled: number; total: number; label: 'DRAFT' | 'READY' | 'AGREED' };
  injectionWarning?: string;
  /** Who the brief is for and who prepared it, shown on exports and the client page. */
  clientName: string;
  freelancerName: string;
  /** The language the client reads questions, agreements and invoices in (docs/LANGUAGES.md). Missing = English. */
  clientLang?: Lang;
  /** The client's email address, once the freelancer has emailed them (docs/SENDING.md). */
  clientEmail?: string;
  /** Emails sent from Gmail or opened in the mail app, each approved with a passkey over its exact text. */
  emails?: SentEmail[];
  notes: string;
  /** Free-text document the freelancer edited by hand (null = generated). */
  documentOverride: string | null;
  aiUsed: boolean;
  /** Voice notes and screenshots read into the message (docs/MEDIA.md): where each word came from. */
  sources?: InputSource[];
  /** v2: every question text sent to the client, so wording is never repeated. */
  askLog?: { slot: string; text: string; round: number }[];
  /** Live Rupee Quote: the freelancer's own rates (rate id → rupees, or percent for 'rush'). Missing = sample rates. */
  rates?: Record<string, number>;
  /** Quote range after the message and after each round of answers (docs/QUOTE.md). */
  quoteLog?: { round: number; lo: number; hi: number; at: string; cause: 'message' | 'answers' }[];
  /** Sign-off (docs/SIGNOFF.md): every version sent for the client's approval, with its fingerprint. */
  agreements?: Agreement[];
  /** Change orders drafted from Scope Guard checks and priced from the freelancer's rates. */
  changeOrders?: ChangeOrder[];
  /** The client accepted delivery (docs/INVOICE.md); payment terms count from this day. */
  delivery?: { acceptedAt: string; by: string; agreementN: number };
  invoices?: Invoice[];
  /** Follow-up reminders you sent (docs/FOLLOWUPS.md): one per waiting item. */
  nudges?: { key: string; at: string }[];
}

/** Who gets paid. Kept in the freelancer's browser; copied onto each invoice. */
export interface PayeeProfile {
  name: string;
  /** UPI ID (VPA), e.g. name@okbank. */
  upi: string;
  /** Udyam registration number (micro/small enterprise), e.g. UDYAM-KR-03-0012345. */
  udyam?: string;
  gstin?: string;
  /** RBI Bank Rate in percent, for the late-payment interest estimate (MSMED Act, Section 16). */
  bankRate?: number;
}

export interface Invoice {
  id: string;
  number: string;
  issuedAt: string;
  /** Payment days counted from delivery acceptance (or from issue when not accepted in the app). */
  dueDays: number;
  dueAt: string;
  basis: 'acceptance' | 'issue';
  lines: { label: string; amount: number }[];
  subtotal: number;
  gstRate: number;
  gst: number;
  advance: number;
  /** Amount the client pays now: subtotal + GST − advance received. */
  due: number;
  payee: PayeeProfile;
  /** Udyam-registered: MSMED Act payment terms are printed and late interest is estimated. */
  msme: boolean;
  text: string;
  /** SHA-256 of what the client reads: `text`, plus its translation when there is one. */
  hash: string;
  /** The invoice in the client's language (docs/LANGUAGES.md), fingerprinted with the English. */
  translated?: { lang: Lang; text: string };
  status: 'issued' | 'paid';
  paid?: { at: string; amount: number; ref: string };
  reminders?: string[];
}

/** One exact text sent for approval: the agreed brief, or a change order. */
export interface Agreement {
  /** 1, 2, 3 … in the order sent. */
  n: number;
  kind: 'brief' | 'change' | 'delivery';
  changeOrderId?: string;
  at: string;
  /** The exact text the client sees and signs. */
  text: string;
  /** SHA-256 (hex) of what the client reads: `text`, plus its translation when there is one. The signature names this. */
  hash: string;
  /** The same text in the client's language (docs/LANGUAGES.md), sent and fingerprinted with the English. */
  translated?: { lang: Lang; text: string };
  /** SHA-256 of the English `text` alone, when translated (version history matches on it). */
  enHash?: string;
  /** Agreed fixed price, if the freelancer set one; otherwise the quote range at sending time. */
  price?: number;
  total: [number, number];
  nonce: string;
  expires: string;
  revoked?: boolean;
  signed?: { name: string; at: string; receivedAt: string };
  declined?: { name: string; note: string; at: string; receivedAt: string };
}

export interface ChangeOrderLine {
  label: string;
  /** The client's words in the later message. */
  quote: string;
  amount: number;
  slot?: string;
  key?: string;
  /** How the amount was found: from your rates, or set by you. */
  priced: 'rates' | 'you' | 'none';
  /** Extra working days this work adds (its work divided by your day rate, in half days), or set by you. */
  days?: number;
  daysBy?: 'rates' | 'you';
}

export interface ChangeOrder {
  id: string;
  n: number;
  at: string;
  checkId: string;
  message: string;
  lines: ChangeOrderLine[];
  status: 'draft' | 'sent' | 'approved' | 'declined';
  /** The signed agreement this change order adds to, if any. */
  basedOn?: number;
}

/** An item the AI proposes. It is only a proposal until Quote Lock passes it. */
export interface AiProposal {
  label: string;
  slot: string;
  status: 'confirmed' | 'unclear';
  quote: string;
  readings?: string[];
}
