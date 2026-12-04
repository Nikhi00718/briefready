// Privacy Shield (FR-8): find personal data in the message so it can be masked
// in exports and before any AI call. Detection is deliberately conservative:
// a missed phone number is shown to the freelancer, who already has it; a false
// mask only hides a few characters in an export.
import type { PrivacyHit } from './types';
import { overlaps } from './text';

interface Rule {
  kind: PrivacyHit['kind'];
  re: RegExp;
}

const UPI_HANDLES =
  'upi|ybl|ibl|axl|paytm|okaxis|oksbi|okhdfcbank|okicici|apl|axisbank|icici|sbi|hdfcbank|kotak|barodampay|yesbank|ptyes|ptsbi|ptaxis|pthdfc|jupiteraxis|fbl|yapl|rapl|freecharge|waaxis|wahdfcbank|waicici|wasbi|idfcbank|federal|pnb|unionbank|indus';

// Order matters: earlier rules win when matches overlap.
const RULES: Rule[] = [
  { kind: 'email', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g },
  { kind: 'url', re: /\b(?:https?:\/\/|www\.)[^\s<>"']+[^\s<>"'.,!?)]/gi },
  { kind: 'upi', re: new RegExp(`\\b[A-Za-z0-9._-]{2,}@(?:${UPI_HANDLES})\\b`, 'gi') },
  // Indian mobile numbers, with or without +91 / 0 prefix and one separator.
  { kind: 'phone', re: /(?<![\w₹$.,])(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?![\d,])/g },
  // Other international numbers written with a leading +.
  { kind: 'phone', re: /(?<![\w₹$])\+\d{1,3}[\s-]?\d[\d\s-]{6,13}\d(?!\d)/g },
  // Aadhaar-like 12 digits in groups of four.
  { kind: 'id-number', re: /(?<![\d,])[2-9]\d{3}\s\d{4}\s\d{4}(?![\d,])/g },
  // PAN.
  { kind: 'id-number', re: /\b[A-Z]{5}\d{4}[A-Z]\b/g },
];

const LABEL: Record<PrivacyHit['kind'], string> = {
  email: 'email',
  phone: 'phone',
  url: 'link',
  upi: 'UPI ID',
  'id-number': 'ID number',
};

export function findPrivate(text: string): PrivacyHit[] {
  const hits: PrivacyHit[] = [];
  const counters: Record<string, number> = {};
  for (const rule of RULES) {
    const re = new RegExp(rule.re.source, rule.re.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const span = { start: m.index, end: m.index + m[0].length };
      if (hits.some((h) => overlaps(h.span, span))) continue;
      counters[rule.kind] = (counters[rule.kind] ?? 0) + 1;
      hits.push({ kind: rule.kind, span, token: `[${LABEL[rule.kind]} ${counters[rule.kind]}]` });
    }
  }
  return hits.sort((a, b) => a.span.start - b.span.start);
}

/** Replace every hit with its token. Hits must come from findPrivate(text). */
export function applyMask(text: string, hits: PrivacyHit[]): string {
  let out = '';
  let last = 0;
  for (const h of [...hits].sort((a, b) => a.span.start - b.span.start)) {
    out += text.slice(last, h.span.start) + h.token;
    last = h.span.end;
  }
  return out + text.slice(last);
}

/** Convenience: mask any string (used for quotes and exports). */
export function maskText(text: string): string {
  return applyMask(text, findPrivate(text));
}
