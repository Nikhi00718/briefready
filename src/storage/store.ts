// Storage adapter (FR-26, NFR-6). The UI depends on the BriefStore interface, so
// Round 3 can add cloud sync without touching pages. Data never leaves the browser.
import type { Brief } from '../engine';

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
}

const KEY = 'briefready.v1.briefs';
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

  save(brief: Brief): void {
    const all = this.readAll().filter((b) => b.id !== brief.id);
    this.writeAll([brief, ...all]);
  }

  remove(id: string): void {
    this.writeAll(this.readAll().filter((b) => b.id !== id));
  }

  wipe(): void {
    try {
      this.storage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }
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
const RATES_KEY = 'briefready.v1.rates';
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

export function saveRates(type: Brief['projectType'], rates: Record<string, number> | undefined, storage: Storage = ratesStorage()): void {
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
const PAYEE_KEY = 'briefready.v1.payee';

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
