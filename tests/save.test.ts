import { describe, expect, it } from 'vitest';
import { analyze } from '../src/engine';
import { isSaved, LocalBriefStore, memoryStorage } from '../src/storage/store';

const brief = () => analyze({ text: 'I need a website for my bakery. Budget ₹25,000.', projectType: 'auto', clientName: '', freelancerName: '' });

describe('save to My briefs', () => {
  it('puts the brief in the list', () => {
    const store = new LocalBriefStore(memoryStorage());
    const b = brief();
    expect(isSaved(b, store)).toBe(false);
    store.save(b);
    expect(isSaved(b, store)).toBe(true);
    expect(store.list().map((x) => x.id)).toEqual([b.id]);
  });

  it('saving again does not make a copy', () => {
    const store = new LocalBriefStore(memoryStorage());
    const b = brief();
    store.save(b);
    store.save(b);
    expect(store.list()).toHaveLength(1);
  });

  it('notices when the browser refuses to store it', () => {
    const full = { ...memoryStorage(), setItem: () => { throw new Error('QuotaExceededError'); } } as Storage;
    const store = new LocalBriefStore(full);
    const b = brief();
    store.save(b);
    expect(isSaved(b, store)).toBe(false);
  });
});
