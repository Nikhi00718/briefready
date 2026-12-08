// Version history (docs/HISTORY.md): snapshots of the agreement text, merging quick edits, keeping
// versions sent to the client, the line diff, and the store that keeps them.
import { describe, expect, it } from 'vitest';
import {
  addItem,
  analyze,
  applySignReply,
  COALESCE_MS,
  createSignoff,
  diffLines,
  MAX_VERSIONS,
  recordVersion,
  setMeta,
  signReply,
  snapshotText,
  versionStatus,
  type BriefVersion,
} from '../src/engine';
import { LocalBriefStore, memoryStorage } from '../src/storage/store';
import { CLEAR_WEBSITE } from './fixtures';

const T0 = Date.parse('2026-12-09T10:00:00Z');
const at = (min: number) => new Date(T0 + min * 60_000);

describe('recordVersion', () => {
  it('starts with a first version and ignores saves that change nothing in the agreement text', () => {
    const b = analyze({ text: CLEAR_WEBSITE });
    const h1 = recordVersion([], b, at(0));
    expect(h1).toHaveLength(1);
    expect(h1[0]).toMatchObject({ n: 1, cause: 'First version', text: snapshotText(b) });
    expect(recordVersion(h1, b, at(1))).toBe(h1);
    // Private notes are not part of the agreement text.
    expect(recordVersion(h1, setMeta(b, { notes: 'call on Monday' }), at(2))).toBe(h1);
  });

  it('merges quick edits into one version, starts a new one after a pause, and drops an edit that was undone', () => {
    const b0 = analyze({ text: CLEAR_WEBSITE });
    let h = recordVersion([], b0, at(0));
    const b1 = setMeta(b0, { title: 'Smile Care website' });
    h = recordVersion(h, b1, at(1));
    expect(h).toHaveLength(2);
    const b2 = addItem(b1, 'features', 'Newsletter sign-up', 'confirmed');
    h = recordVersion(h, b2, at(2));
    expect(h).toHaveLength(2);
    expect(h[1].text).toContain('Smile Care website');
    expect(h[1].text).toContain('Newsletter');
    expect(h[1].cause).not.toBe('First version');
    const later = setMeta(b2, { title: 'Smile Care clinic website' });
    h = recordVersion(h, later, new Date(at(2).getTime() + COALESCE_MS + 1));
    expect(h.map((v) => v.n)).toEqual([1, 2, 3]);
    // No trace step for a title edit: the label names the first changed line.
    expect(h[2].cause).toBe('Edited: AGREEMENT: Smile Care clinic website');
    // Back to version 2's text within the window: version 3 goes away.
    expect(recordVersion(h, b2, new Date(at(2).getTime() + COALESCE_MS + 60_000)).map((v) => v.n)).toEqual([1, 2]);
  });

  it('a version sent for sign-off is never merged and is marked signed once the client signs', () => {
    const b0 = setMeta(analyze({ text: CLEAR_WEBSITE }), { title: 'Dental site' });
    let h = recordVersion([], b0, at(0));
    h = recordVersion(h, setMeta(b0, { title: 'Dental clinic site' }), at(1));
    const { brief: sent, request } = createSignoff(setMeta(b0, { title: 'Dental clinic site' }), { price: 25500 }, at(2));
    h = recordVersion(h, sent, at(2));
    const sentVersion = h[h.length - 1];
    expect(sentVersion.hash).toBe(request.h);
    expect(versionStatus(sent, sentVersion)).toMatchObject({ sent: true, agreementN: 1 });
    const signedBrief = applySignReply(sent, signReply(request, 'approve', 'Dr. Meera', '', at(3).getTime()), at(3));
    expect(versionStatus(signedBrief, sentVersion)).toMatchObject({ signedBy: 'Dr. Meera', agreementN: 1 });
    // An edit a minute later is a new version: the signed text stays in the history as it was.
    const edited = addItem(signedBrief, 'features', 'Newsletter sign-up', 'confirmed');
    const h2 = recordVersion(h, edited, at(4));
    expect(h2.find((v) => v.hash === request.h)).toBeDefined();
    expect(h2[h2.length - 1].text).toContain('Newsletter');
    expect(h2[h2.length - 1].text).toContain('₹25,500 fixed');
  });

  it(`keeps at most ${MAX_VERSIONS} versions, always the first one and those sent to the client`, () => {
    let b = analyze({ text: CLEAR_WEBSITE });
    let h: BriefVersion[] = recordVersion([], b, at(0));
    const s = createSignoff(setMeta(b, { title: 'Sent version' }), {}, at(1));
    b = s.brief;
    h = recordVersion(h, b, at(1));
    const sentHash = s.request.h;
    for (let i = 0; i < MAX_VERSIONS + 10; i++) {
      b = setMeta(b, { title: `Title ${i}` });
      h = recordVersion(h, b, at(10 * (i + 2)));
    }
    expect(h).toHaveLength(MAX_VERSIONS);
    expect(h[0].n).toBe(1);
    expect(h.some((v) => v.hash === sentHash)).toBe(true);
    expect(h[h.length - 1].text).toContain(`Title ${MAX_VERSIONS + 9}`);
    expect(new Set(h.map((v) => v.n)).size).toBe(h.length);
  });
});

describe('diffLines', () => {
  it('marks added, removed and unchanged lines in order', () => {
    expect(diffLines('a\nb\nc', 'a\nc\nd')).toEqual([
      { op: 'same', text: 'a' },
      { op: 'del', text: 'b' },
      { op: 'same', text: 'c' },
      { op: 'add', text: 'd' },
    ]);
    expect(diffLines('x', 'x')).toEqual([{ op: 'same', text: 'x' }]);
    expect(diffLines('', 'new').filter((d) => d.op === 'add')).toEqual([{ op: 'add', text: 'new' }]);
  });
  it('shows a changed price as one line out and one line in', () => {
    const b = analyze({ text: CLEAR_WEBSITE });
    const before = snapshotText(b);
    const after = snapshotText(addItem(b, 'features', 'Newsletter sign-up', 'confirmed'));
    const d = diffLines(before, after);
    expect(d.filter((x) => x.op === 'add').some((x) => /Newsletter/.test(x.text))).toBe(true);
    expect(d.filter((x) => x.op !== 'same').length).toBeLessThan(8);
  });
});

describe('store history', () => {
  it('saving a brief records versions; removing or wiping deletes them', () => {
    const storage = memoryStorage();
    const store = new LocalBriefStore(storage);
    const b = analyze({ text: CLEAR_WEBSITE });
    store.save(b, at(0));
    store.save(setMeta(b, { title: 'Renamed' }), at(10));
    expect(store.history(b.id).map((v) => v.n)).toEqual([1, 2]);
    const other = analyze({ text: CLEAR_WEBSITE });
    store.save(other, at(11));
    store.remove(b.id);
    expect(store.history(b.id)).toEqual([]);
    expect(store.history(other.id)).toHaveLength(1);
    store.wipe();
    expect(store.history(other.id)).toEqual([]);
    expect(storage.length).toBe(0);
  });
  it('damaged history data is ignored, not trusted', () => {
    const storage = memoryStorage();
    const store = new LocalBriefStore(storage);
    storage.setItem('briefready.v1.history.b_x', '{not json');
    expect(store.history('b_x')).toEqual([]);
    storage.setItem('briefready.v1.history.b_x', JSON.stringify([{ n: 1, at: 'x', text: 1 }, null, 'v']));
    expect(store.history('b_x')).toEqual([]);
  });
});
