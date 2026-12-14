// Every English phrase a client can see in a question, an option or a document line, gathered from the
// project templates and lexicons. tests/languages.test.ts checks each catalog covers all of them, so a
// new template string cannot ship untranslated.
import { NOTHING_ELSE, SUGGEST_OPTION } from '../agentV2';
import { DESIGN_ITEMS, FEATURES, PAYMENT_METHODS, PLATFORMS } from '../lexicon/features';
import { RISKS, VAGUE } from '../lexicon/vague';
import { PROJECT_TYPES, template } from '../projects';

const MARK = '@@answer@@';

/** Readings written in the extractor (not in a lexicon). */
const EXTRA = ['Exactly that', 'A little more is fine', 'Please suggest', 'A little later is fine', 'It is a hard deadline', 'Flexible for the right features', 'Keep it as the client wrote it', 'Both'];

export function requiredPhrases(): string[] {
  const s = new Set<string>();
  for (const type of PROJECT_TYPES) {
    const tpl = template(type);
    s.add(tpl.label);
    s.add(tpl.noun);
    s.add(tpl.greeting);
    for (const sl of tpl.slots) {
      s.add(sl.label);
      s.add(sl.question.missing);
      if (sl.question.unclear) s.add(sl.question.unclear);
      for (const o of sl.question.options) s.add(o);
    }
    for (const f of tpl.scopeFence ?? []) s.add(f.text);
    for (const sl of tpl.slots) {
      // Answer labels ("Pages: …", "Changes included: …") have their own prefixes.
      const label = sl.answerLabel?.(MARK);
      if (label) s.add(label.slice(0, label.indexOf(`: ${MARK}`)));
      for (const f of sl.followUps ?? []) if (f.deliverable) s.add(f.deliverable);
    }
  }
  for (const v of VAGUE) for (const r of v.readings) s.add(r);
  for (const r of RISKS) s.add(r.safer);
  for (const list of [FEATURES, PAYMENT_METHODS, PLATFORMS, DESIGN_ITEMS]) for (const f of list) s.add(f.label);
  for (const x of [...EXTRA, SUGGEST_OPTION, NOTHING_ELSE]) s.add(x);
  return [...s];
}
