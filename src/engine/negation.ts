// "No blog please", "not online ordering", "we don't need an app", "COD nahi chahiye": words that name a
// feature in order to rule it out. Such a mention must never become a confirmed requirement.
import { NEED_WORDS, NOT_WORDS, saysNo } from './lexicon/indic';
import type { Span } from './types';

const BEFORE =
  /(?:^|[^\p{L}])(?:(?:no|without)(?:\s+any)?\s+[\p{L}-]+|no need (?:of|for)|no|without|not (?:looking for|interested in)|not|(?:do|does|did)(?:n['’]?t| not) (?:need|want|require)|won['’]?t need|skip|avoid|leave out|remove|except|instead of|rather than)\s+(?:(?:a|an|any|the|of|for|to|have|my|our|online|separate|extra|such|[\p{L}-]+ (?:or|and|\/))\s+){0,3}$/iu;
/** "not only", "not just" and "no problem" name things the client does want. */
const NOT_A_NO = /(?:not (?:only|just|sure)|no (?:problem|issue|worries|doubt|time|delay|idea)|without (?:delay|fail|any delay))\s+(?:[\p{L}-]+\s+){0,3}$/iu;
/** "blog vendam", "login section vaddu", "blog beda": right after, or one word later (not past a "want"). */
const INDIC_AFTER = new RegExp(String.raw`^\s*(?:(?!(?:${NEED_WORDS})(?![\p{L}\p{M}]))[\p{L}\p{M}]+\s+)?(?:${NOT_WORDS})(?![\p{L}\p{M}])`, 'iu');
const AFTER = /^\s*(?:(?:bhi|to|toh|wala|wali|section|page|feature|option)\s+)?(?:nahi|nahin|nahee|nai|mat)\b(?!\s*(?:pata|decided))|^\s*(?:is|are)?\s*not (?:needed|required|necessary|wanted)\b|^\s*ki (?:zaroorat|jarurat|zarurat) nahi/iu;

/** Is the mention at `span` ruled out by the words around it, within the same clause? */
export function isNegated(text: string, span: Span): boolean {
  const head = text.slice(Math.max(0, span.start - 60), span.start);
  const before = head.slice(Math.max(head.lastIndexOf('\n'), head.search(/[.,;:!?](?=[^.,;:!?]*$)/)) + 1);
  if (NOT_A_NO.test(before)) return false;
  if (BEFORE.test(before)) return true;
  const tail = text.slice(span.end, span.end + 40).split(/[.,;:!?\n।]/)[0];
  return AFTER.test(tail) || INDIC_AFTER.test(tail) || saysNo(text, tail);
}
