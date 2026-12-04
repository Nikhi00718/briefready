// Question Critic (FR-15). Mechanically checkable framing mistakes from the
// interviewer-mistake framework of Shen, Singhal & Breaux (2025): too long,
// jargon, technical, asking for solutions, several questions in one, vague
// question, no options. Runs on every template (tests) and every edited question (UI).
import { compile, VAGUE } from './lexicon/vague';

export interface CriticIssue {
  rule: 'too-long' | 'jargon' | 'double' | 'options' | 'solution' | 'vague' | 'leading' | 'empty';
  message: string;
}

export const MAX_WORDS = 22;

const JARGON = /\b(?:api|apis|cms|ssl|seo|hosting|server|backend|back-end|frontend|front-end|database|db|ui|ux|framework|deploy(?:ment)?|repo(?:sitory)?|sdk|json|plugin|wordpress|react|cloud|dns|cdn|vps|mvp|responsive|integration|stack|devops|kyc|ssr|spa|pwa)\b/i;
const SOLUTION = /\bhow should (?:we|i) (?:build|design|implement|code|develop|structure)\b|\bwhich (?:technology|framework|tech stack|language|database) should\b|\bwhat (?:architecture|tech stack)\b/i;
const LEADING = /\b(?:don't you|wouldn't you|surely|obviously|you must|you have to|isn't it better|right\?$)/i;
const VAGUE_IN_QUESTION = VAGUE.filter((e) => ['look', 'quality', 'size'].includes(e.category)).map((e) => compile(e.pattern));

export function critique(text: string, options: string[], allowFreeText = true): CriticIssue[] {
  const issues: CriticIssue[] = [];
  const t = text.trim();
  if (!t) return [{ rule: 'empty', message: 'The question is empty.' }];
  // Quoted client words are allowed to be vague or technical: that is the point of a clarification.
  const own = t.replace(/"[^"]*"/g, '""');
  const words = own.split(/\s+/).filter(Boolean).length;
  if (words > MAX_WORDS) issues.push({ rule: 'too-long', message: `Keep it under ${MAX_WORDS} words (now ${words}).` });
  const jargon = own.match(JARGON);
  if (jargon) issues.push({ rule: 'jargon', message: `"${jargon[0]}" may be jargon for the client; use everyday words.` });
  if ((own.match(/\?/g) ?? []).length > 1) issues.push({ rule: 'double', message: 'Ask one thing per question.' });
  if (SOLUTION.test(own)) issues.push({ rule: 'solution', message: 'Ask about the need, not how to build it.' });
  if (LEADING.test(own)) issues.push({ rule: 'leading', message: 'This sounds pushy; offer neutral options.' });
  for (const re of VAGUE_IN_QUESTION) {
    const m = own.match(new RegExp(re.source, 'iu'));
    if (m) {
      issues.push({ rule: 'vague', message: `"${m[0]}" is itself vague; the client may read it differently.` });
      break;
    }
  }
  const real = options.map((o) => o.trim()).filter(Boolean);
  if (real.length < 2 && !allowFreeText) issues.push({ rule: 'options', message: 'Give 2–4 options so the client can tap.' });
  if (real.length === 1) issues.push({ rule: 'options', message: 'One option is not a choice; add another or remove it.' });
  if (real.length > 6) issues.push({ rule: 'options', message: 'Too many options; keep it to 2–5.' });
  const optJargon = real.find((o) => JARGON.test(o.replace(/\(.*?\)/g, '')));
  if (optJargon) issues.push({ rule: 'jargon', message: `Option "${optJargon}" may be jargon for the client.` });
  return issues;
}
