// The client's language on the freelancer's side (docs/LANGUAGES.md): a picker, the catalog for the
// brief, and links and messages built in that language. Catalogs load on demand.
import { useEffect, useState } from 'react';
import {
  availableLangs,
  ENGLISH,
  encodePayload,
  langEnglish,
  LANGS,
  linkFor,
  loadCatalog,
  localizeQuestions,
  questionsMessage,
  questionsMessageFor,
  setClientLang,
  tr,
  type Brief,
  type Catalog,
  type Key,
  type Lang,
  type Question,
  type QuestionPayload,
} from '../engine';
import { baseUrl } from './router';
import { withRelay } from './relay';

const ENGLISH_ONLY: Catalog | null = null;

/** The catalog for a language, loaded once; null while loading or for English. */
export function useCatalog(lang: Lang | undefined): Catalog | null {
  const [cat, setCat] = useState<Catalog | null>(ENGLISH_ONLY);
  useEffect(() => {
    let live = true;
    if (!lang || lang === 'en') {
      setCat(null);
      return;
    }
    loadCatalog(lang).then((c) => live && setCat(c));
    return () => {
      live = false;
    };
  }, [lang]);
  return cat;
}

/** The catalog for this brief's client, or undefined for English. */
export const catalogFor = async (brief: Brief): Promise<Catalog | undefined> => (brief.clientLang && brief.clientLang !== 'en' ? loadCatalog(brief.clientLang) : undefined);

/** A question link and its WhatsApp message, in the client's language when the brief has one. */
export async function questionShare(brief: Brief, payload: QuestionPayload, questions: Question[]): Promise<{ link: string; message: string }> {
  const cat = await catalogFor(brief);
  // With the answer relay on, the link also carries this brief's mailbox (docs/SENDING.md).
  const p = await withRelay(cat ? localizeQuestions(payload, cat) : payload, brief.id);
  const link = linkFor('a', await encodePayload(p), baseUrl());
  return { link, message: cat ? questionsMessageFor(p, link, cat) : questionsMessage(brief, questions, link) };
}

export function LanguagePicker({ brief, update, compact = false }: { brief: Brief; update: (b: Brief) => void; compact?: boolean }) {
  const current = brief.clientLang ?? 'en';
  const langs = availableLangs();
  return (
    <div className={compact ? 'lang-picker compact' : 'lang-picker'}>
      <label className="small">
        Client's language{' '}
        <select className="select" value={current} onChange={(e) => update(setClientLang(brief, e.target.value as Lang))} aria-label="Client's language">
          {LANGS.filter((l) => langs.includes(l.code)).map((l) => (
            <option key={l.code} value={l.code}>
              {l.code === 'en' ? 'English' : `${l.name} · ${l.english}`}
            </option>
          ))}
        </select>
      </label>
      {current !== 'en' && !compact && (
        <span className="tiny muted">
          The client reads questions, agreements and invoices in {langEnglish(current)}, with the English alongside; their answers come back in English. Draft translation, pending a native speaker's review.
        </span>
      )}
    </div>
  );
}

/**
 * Client pages: the catalog for the link's language, a toggle to English, and t() for UI strings.
 * `ready` is false while the catalog loads, so the page does not flash English first.
 */
export function useClientLang(lang: Lang | undefined) {
  const cat = useCatalog(lang);
  const [english, setEnglish] = useState(false);
  const local = Boolean(lang && lang !== 'en');
  const active = local && !english && cat ? cat : ENGLISH;
  return {
    ready: !local || cat !== null,
    local,
    english: !local || english,
    toggle: () => setEnglish((e) => !e),
    t: (key: Key, vars?: Record<string, string | number>) => tr(active, key, vars),
    /** The label for the toggle button, in the language it switches to. */
    toggleLabel: !local ? '' : english && cat ? tr(cat, 'ui.showLang', { language: langNameOf(lang!) }) : tr(ENGLISH, 'ui.showEnglish'),
  };
}

const langNameOf = (l: Lang) => LANGS.find((x) => x.code === l)?.name ?? l;
