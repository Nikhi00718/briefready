// Public API of the BriefReady engine. The UI imports only from here.
export * from './types';
export { analyze, changeProjectType, recompute, selectRound, MAX_ROUNDS, LINK_DAYS, type AnalyzeInput } from './brief';
export {
  addQuestion,
  applyAnswers,
  applyReply,
  checkReply,
  editQuestion,
  markAgreed,
  resumeAgent,
  revokeLink,
  setQuestionSelected,
  currentRoundPayload,
  shareRound,
  skipQuestion,
  stopAgent,
  unmarkAgreed,
  AgentError,
  type ReplyCheck,
} from './agent';
export { addDeliverable, addItem, editItem, mergeAiProposals, removeDeliverable, removeItem, setDeliverable, setClientLang, setMeta, setRates, setScopeFence } from './edits';
export { critique, MAX_WORDS, type CriticIssue } from './critic';
export { buildHandoff, currentRound, questionsMessage, toMarkdown, toPlainText, toWhatsApp, understoodMessage } from './export';
export {
  decodePayload,
  encodePayload,
  extractPayload,
  isExpired,
  linkFor,
  LinkError,
  validateQuestionPayload,
  validateReplyPayload,
  type LinkQuestion,
  type QuestionPayload,
  type ReplyPayload,
  type RelayRef,
  fromB64url,
  toB64url,
} from './links';
export { checkChange } from './scope';
export { parseChatExport, joinMessages, type ChatExport } from './whatsapp';
export { priceBlockers } from './gapMap';
export { findPrivate, maskText } from './privacy';
export { detectIndic, type IndicLanguage } from './lexicon/indic';
export { PROJECTS, PROJECT_TYPES, template } from './projects';
export { detectProjectType } from './detect';
export { MAX_INPUT_CHARS, findQuote, localDay } from './text';
export { vagueWhy } from './vagueness';
export { buildQuote, fmtRange, quoteMessage, ratesFor, rupeeValues } from './pricing/quote';
export { priceBook, PRICE_BOOKS } from './pricing/books';
export type { Quote, QuoteLine, QuoteDriver, Rate, PriceBook, BudgetFit } from './pricing/types';
export {
  agreementText,
  applySignReply,
  changeOrderText,
  changesSinceSigned,
  checkSignReply,
  createSignoff,
  draftChangeOrder,
  editChangeOrder,
  pendingAgreement,
  requestFor,
  revokeAgreement,
  rupees,
  sendChangeOrder,
  signedAgreement,
  signReply,
  validateSignReply,
  validateSignRequest,
  SIGN_DAYS,
  type SignCheck,
  type SignReply,
  type SignRequest,
} from './signoff';
export { sha256Hex } from './sha256';
export { changeOrderDays, deliveryText, requestDelivery, workDays } from './signoff';
export { applyClientMemory, CARRY_SLOTS, clientKey, clientProfile, paymentSummary, usableTerms, type ClientProfile, type RememberedTerm } from './clients';
export { NUDGE_AFTER_DAYS, nudgeMessage, PAYMENT_LEAD_DAYS, PAYMENT_REPEAT_DAYS, recordNudge, waitingBoard, waitingOn, type NudgeState, type WaitItem, type WaitKind } from './followups';
export { COALESCE_MS, diffLines, MAX_VERSIONS, recordVersion, snapshotText, versionStatus, type BriefVersion, type DiffLine } from './history';
export {
  billableLines,
  checkProfile,
  createInvoice,
  evidencePack,
  invoiceRequest,
  paidReport,
  validatePaidReport,
  checkPaidReport,
  type PaidReport,
  type PaidCheck,
  lateStatus,
  markPaid,
  recordReminder,
  reminderMessage,
  upiLink,
  upiLinkFor,
  validateInvoiceRequest,
  MSME_DEFAULT_DAYS,
  MSME_MAX_DAYS,
  type InvoiceRequest,
  type ProfileCheck,
} from './invoice';
export {
  availableLangs,
  composeBilingual,
  ENGLISH,
  isLang,
  langEnglish,
  langName,
  LANGS,
  loadCatalog,
  localizeQuestions,
  questionsMessageFor,
  mismatches,
  splitBilingual,
  tr,
  translateDoc,
  translateOption,
  translateQuestion,
  type Catalog,
  type Key,
  type Lang,
} from './i18n';
export { clock, composeMessage, fromBoxedLines, fromTimedWords, receiptLabel, receiptOf, sourceHeader, withoutCovered, type InputSource, type SourceReceipt, type SourceWord } from './sources';
// Relay, sync and mail are imported from their modules directly (./relay, ./sync, ./mail), so the code
// that only lazy-loaded screens use stays out of the main bundle.
