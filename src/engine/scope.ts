// Scope Guard, basic (FR-28): check a later client message ("can you also add
// delivery tracking? small change only") against the brief. Requests the brief
// already covers are in scope; new ones are drafted into a polite reply that
// offers a quote. The freelancer edits and sends the reply themselves.
import { clone, trace } from './brief';
import { extractItems } from './extract';
import { findPrivate } from './privacy';
import { template } from './projects';
import { cleanInput, uid } from './text';
import type { Brief, ChangeCheck } from './types';
import { scanRisks, scanVagueness } from './vagueness';

const STOPWORDS = new Set('a an the to of for and or with on in our my we i you can could please also add just only small change new some more it is be will need want should us'.split(' '));

function tokens(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .map((w) => w.replace(/s$/, ''))
      .filter((w) => w.length > 2 && !STOPWORDS.has(w)),
  );
}

function similar(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / Math.min(A.size, B.size);
}

export function checkChange(input: Brief, rawMessage: string, now = new Date()): Brief {
  const brief = clone(input);
  const message = cleanInput(rawMessage).slice(0, 4000);
  const tpl = template(brief.projectType);
  const privacy = findPrivate(message);
  const vague = scanVagueness(message, privacy.map((p) => p.span));
  const risks = scanRisks(message);
  const ex = extractItems(message, tpl, [], [], privacy);
  const deliverableSlots = new Set(tpl.slots.filter((s) => s.kind === 'deliverable').map((s) => s.id));
  const requests = ex.items.filter((i) => i.status === 'confirmed' && deliverableSlots.has(i.slot) && i.key !== 'content-client');
  const agreed = brief.items.filter((i) => i.status === 'confirmed' || i.status === 'assumption');
  const agreedKeys = new Set(agreed.map((i) => i.key).filter(Boolean));
  const deliverables = brief.deliverables.filter((d) => d.text.trim());

  const inScope: ChangeCheck['inScope'] = [];
  const outOfScope: ChangeCheck['outOfScope'] = [];
  for (const r of requests) {
    const quote = r.quote?.text ?? r.label;
    let match: string | undefined;
    // "2 more pages", "one extra concept": more of something already agreed is still new work.
    const countSlot = tpl.slots.find((s) => s.id === r.slot)?.unit;
    if (countSlot && /\b(?:more|extra|additional|another|plus)\b/i.test(quote)) {
      outOfScope.push({ label: r.label, quote, slot: r.slot, key: r.key });
      continue;
    }
    if (r.key && r.key !== 'need-clause' && agreedKeys.has(r.key)) match = agreed.find((i) => i.key === r.key)?.label;
    if (!match) {
      const best = [...deliverables.map((d) => d.text), ...agreed.map((i) => i.label)]
        .map((t) => ({ t, s: similar(r.label + ' ' + quote, t) }))
        .sort((a, b) => b.s - a.s)[0];
      if (best && best.s >= 0.6) match = best.t;
    }
    if (match) inScope.push({ label: r.label, quote, matchedItem: match });
    else outOfScope.push({ label: r.label, quote, slot: r.slot, key: r.key });
  }
  const flags = [
    ...risks.map((r) => `"${r.term}" — ${r.risk}`),
    ...vague.filter((v) => v.category === 'time' || v.category === 'size').map((v) => `"${v.term}" is vague`),
  ];

  const name = brief.clientName ? ` ${brief.clientName}` : '';
  // A draft brief is not an agreement yet, so the reply must not claim one.
  const basis = brief.readiness.label === 'AGREED' ? 'what we agreed' : 'what we discussed so far';
  let reply: string;
  if (outOfScope.length) {
    const list = outOfScope.map((o) => o.label.toLowerCase()).join(' and ');
    reply = `Hi${name}! Happy to add ${list}. ${outOfScope.length > 1 ? 'They are' : 'It is'} outside ${basis} in the brief (version ${brief.version}), so I'll send you a short quote and the extra time needed today.`;
    if (inScope.length) reply += ` ${inScope.map((i) => i.label).join(' and ')} ${inScope.length > 1 ? 'are' : 'is'} already included, no extra cost.`;
  } else if (inScope.length) {
    reply = `Hi${name}! ${inScope.map((i) => i.label).join(' and ')} ${inScope.length > 1 ? 'are' : 'is'} already part of ${basis}, so no extra cost. I'll include it as planned.`;
  } else {
    reply = `Hi${name}! Could you tell me a bit more about what you'd like to change? Then I can check it against ${basis}.`;
  }

  const check: ChangeCheck = { id: uid('chg'), at: now.toISOString(), message: message, inScope, outOfScope, flags, reply };
  brief.changeChecks = [check, ...brief.changeChecks].slice(0, 20);
  trace(brief, 'guard', `Scope Guard: ${outOfScope.length} new request(s) outside the brief, ${inScope.length} already included.`, outOfScope.length ? 'warn' : 'info', now);
  return brief;
}
