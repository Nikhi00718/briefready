// Storage adapter (FR-26, NFR-6). The UI depends on the BriefStore interface. Briefs stay in this
// browser; optional sync (docs/SENDING.md) copies them, sealed, to the freelancer's other devices.
import { recordVersion, type Brief, type BriefVersion } from '../engine';
import { deleteMedia } from './media';

export interface BriefSummary {
  id: string;
  title: string;
  projectType: Brief['projectType'];
  updatedAt: string;
  readiness: Brief['readiness'];
  state: Brief['agent']['state'];
  round: number;
}

export interface BriefStore {
  list(): BriefSummary[];
  get(id: string): Brief | null;
  save(brief: Brief): void;
  remove(id: string): void;
  wipe(): void;
  /** Saved versions of a brief, oldest first (docs/HISTORY.md). */
  history(id: string): BriefVersion[];
  /** Every brief, for sync. */
  all(): Brief[];
  /** Brief id → when it was deleted on this device (so sync does not bring it back). */
  deleted(): Record<string, string>;
}

/** Fired on window after a brief is saved or removed (sync listens). */
export const CHANGED = 'briefready:changed';
const DELETED_KEY = 'briefready.v1.deleted';
const changed = () => {
  if (typeof dispatchEvent === 'function' && typeof Event === 'function') dispatchEvent(new Event(CHANGED));
};

const KEY = 'briefready.v1.briefs';
const HISTORY_PREFIX = 'briefready.v1.history.';
const MAX_BRIEFS = 50;

function isBrief(x: unknown): x is Brief {
  if (!x || typeof x !== 'object') return false;
  const b = x as Partial<Brief>;
  return b.schema === 1 && typeof b.id === 'string' && typeof b.original === 'string' && Array.isArray(b.items) && Array.isArray(b.questions);
}

export class LocalBriefStore implements BriefStore {
  constructor(private readonly storage: Storage = globalThis.localStorage) {}

  private readAll(): Brief[] {
    try {
      const raw = this.storage.getItem(KEY);
      if (!raw) return [];
      const data = JSON.parse(raw);
      return Array.isArray(data) ? data.filter(isBrief) : [];
    } catch {
      return [];
    }
  }

  private writeAll(briefs: Brief[]) {
    try {
      for (const b of briefs.slice(MAX_BRIEFS)) this.storage.removeItem(HISTORY_PREFIX + b.id);
      this.storage.setItem(KEY, JSON.stringify(briefs.slice(0, MAX_BRIEFS)));
    } catch {
      // Storage full or blocked (private mode): keep working in memory.
    }
  }

  list(): BriefSummary[] {
    return this.readAll()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((b) => ({ id: b.id, title: b.title, projectType: b.projectType, updatedAt: b.updatedAt, readiness: b.readiness, state: b.agent.state, round: b.agent.round }));
  }

  get(id: string): Brief | null {
    return this.readAll().find((b) => b.id === id) ?? null;
  }

  save(brief: Brief, now = new Date()): void {
    const all = this.readAll().filter((b) => b.id !== brief.id);
    this.writeAll([brief, ...all]);
    const before = this.history(brief.id);
    const after = recordVersion(before, brief, now);
    if (after !== before) this.writeHistory(brief.id, after);
    changed();
  }

  all(): Brief[] {
    return this.readAll();
  }

  deleted(): Record<string, string> {
    try {
      const d = JSON.parse(this.storage.getItem(DELETED_KEY) ?? '{}');
      return d && typeof d === 'object' && !Array.isArray(d) ? Object.fromEntries(Object.entries(d).filter(([, v]) => typeof v === 'string')) as Record<string, string> : {};
    } catch {
      return {};
    }
  }

  /** Remember deletions (pruned after 90 days, when the synced copy has expired anyway). */
  private markDeleted(id: string, now = new Date()) {
    const cutoff = new Date(now.getTime() - 90 * 864e5).toISOString();
    const d = Object.fromEntries(Object.entries({ ...this.deleted(), [id]: now.toISOString() }).filter(([, at]) => at > cutoff));
    try {
      this.storage.setItem(DELETED_KEY, JSON.stringify(d));
    } catch {
      /* ignore */
    }
  }

  remove(id: string): void {
    this.writeAll(this.readAll().filter((b) => b.id !== id));
    this.markDeleted(id);
    void deleteMedia(id);
    try {
      this.storage.removeItem(HISTORY_PREFIX + id);
    } catch {
      /* ignore */
    }    changed();
  }

  wipe(): void {
    try {
      const keys: string[] = [];
      for (let i = 0; i < this.storage.length; i++) {
        const k = this.storage.key(i);
        if (k?.startsWith(HISTORY_PREFIX)) keys.push(k);
      }
      for (const k of keys) this.storage.removeItem(k);
      this.storage.removeItem(KEY);
      this.storage.removeItem(DELETED_KEY);
      void deleteMedia();
    } catch {
      /* ignore */
    }
  }

  history(id: string): BriefVersion[] {
    try {
      const data = JSON.parse(this.storage.getItem(HISTORY_PREFIX + id) ?? '[]');
      if (!Array.isArray(data)) return [];
      return data.filter(
        (v): v is BriefVersion =>
          v && typeof v === 'object' && Number.isInteger(v.n) && typeof v.at === 'string' && typeof v.text === 'string' && typeof v.hash === 'string' && typeof v.cause === 'string' && Number.isInteger(v.v),
      );
    } catch {
      return [];
    }
  }

  private writeHistory(id: string, versions: BriefVersion[]) {
    try {
      this.storage.setItem(HISTORY_PREFIX + id, JSON.stringify(versions));
    } catch {
      // Storage full: keep the first and the latest few versions rather than none.
      try {
        this.storage.setItem(HISTORY_PREFIX + id, JSON.stringify([versions[0], ...versions.slice(-5)].filter((v, i, a) => a.indexOf(v) === i)));
      } catch {
        /* history is a convenience; the brief itself is saved */
      }
    }
  }
}

/** True when this exact version of the brief is in storage (saving fails silently if storage is full or blocked). */
export function isSaved(brief: Brief, from: BriefStore = store): boolean {
  return from.get(brief.id)?.updatedAt === brief.updatedAt;
}

export const store: BriefStore = typeof localStorage !== 'undefined' ? new LocalBriefStore() : new LocalBriefStore(memoryStorage());

export function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

// The freelancer's own rates for the Live Rupee Quote, per project type. Stays in this browser.
export const RATES_KEY = 'briefready.v1.rates';
type SavedRates = Partial<Record<Brief['projectType'], Record<string, number>>>;

function readRates(storage: Storage): SavedRates {
  try {
    const raw = JSON.parse(storage.getItem(RATES_KEY) ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: SavedRates = {};
    for (const [type, rates] of Object.entries(raw)) {
      if (!['website', 'app', 'design', 'custom'].includes(type) || !rates || typeof rates !== 'object') continue;
      const clean: Record<string, number> = {};
      for (const [k, v] of Object.entries(rates as Record<string, unknown>)) if (typeof v === 'number' && Number.isFinite(v) && v >= 0) clean[k] = v;
      out[type as Brief['projectType']] = clean;
    }
    return out;
  } catch {
    return {};
  }
}

const ratesStorage = (): Storage => (typeof localStorage !== 'undefined' ? localStorage : memoryStorage());

export function loadRates(type: Brief['projectType'], storage: Storage = ratesStorage()): Record<string, number> | undefined {
  return readRates(storage)[type];
}

/** When the freelancer's settings (name, rates, payee) last changed: sync keeps the newer set. */
export const SETTINGS_AT = 'briefready.v1.settingsAt';
export function touchSettings(storage: Storage = ratesStorage(), now = new Date()): void {
  try {
    storage.setItem(SETTINGS_AT, now.toISOString());
  } catch {
    /* ignore */
  }
}

export function saveRates(type: Brief['projectType'], rates: Record<string, number> | undefined, storage: Storage = ratesStorage()): void {
  touchSettings(storage);
  const all = readRates(storage);
  if (rates) all[type] = rates;
  else delete all[type];
  try {
    storage.setItem(RATES_KEY, JSON.stringify(all));
  } catch {
    /* storage full or blocked: rates stay on this brief only */
  }
}

// The freelancer's payee details for invoices (name, UPI ID, Udyam, GSTIN, bank rate). Stays in this browser.
export const PAYEE_KEY = 'briefready.v1.payee';

export function loadPayee(storage: Storage = ratesStorage()): Partial<import('../engine').PayeeProfile> {
  try {
    const raw = JSON.parse(storage.getItem(PAYEE_KEY) ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Partial<import('../engine').PayeeProfile> = {};
    for (const k of ['name', 'upi', 'udyam', 'gstin'] as const) if (typeof raw[k] === 'string') out[k] = raw[k].slice(0, 120);
    if (typeof raw.bankRate === 'number' && Number.isFinite(raw.bankRate)) out.bankRate = raw.bankRate;
    return out;
  } catch {
    return {};
  }
}

export function savePayee(p: Partial<import('../engine').PayeeProfile>, storage: Storage = ratesStorage()): void {
  touchSettings(storage);
  try {
    storage.setItem(PAYEE_KEY, JSON.stringify(p));
  } catch {
    /* storage blocked */
  }
}

/** Next invoice number across every brief in this browser: INV-<year>-<nnn>. */
export function nextInvoiceNumber(briefStore: BriefStore = store, now = new Date()): string {
  const year = now.getFullYear();
  let max = 0;
  for (const s of briefStore.list()) {
    for (const inv of briefStore.get(s.id)?.invoices ?? []) {
      const m = inv.number.match(new RegExp(`^INV-${year}-([0-9]+)$`));
      if (m) max = Math.max(max, Number(m[1]));
    }
  }
  return `INV-${year}-${String(max + 1).padStart(3, '0')}`;
}
