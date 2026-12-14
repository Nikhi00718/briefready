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
