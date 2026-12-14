// Voice notes and screenshots for receipts (docs/MEDIA.md). Kept in this browser's IndexedDB, next to the
// brief, so a receipt can play the moment or show the place on the image. Screenshots are stored after
// personal details are covered; nothing is uploaded. Deleting a brief or "Wipe all" deletes its media.
const DB = 'briefready-media';
const STORE = 'media';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('No IndexedDB'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).finally(() => db.close());
}

const key = (briefId: string, sourceId: string) => `${briefId}/${sourceId}`;

export const saveMedia = (briefId: string, sourceId: string, blob: Blob) => run('readwrite', (s) => s.put(blob, key(briefId, sourceId)));

export async function loadMedia(briefId: string, sourceId: string): Promise<Blob | undefined> {
  try {
    return (await run<Blob | undefined>('readonly', (s) => s.get(key(briefId, sourceId)) as IDBRequest<Blob | undefined>)) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Delete every voice note and screenshot of a brief (or of all briefs). */
export async function deleteMedia(briefId?: string): Promise<void> {
  try {
    if (!briefId) {
      await run('readwrite', (s) => s.clear());
      return;
    }
    await run('readwrite', (s) => s.delete(IDBKeyRange.bound(`${briefId}/`, `${briefId}/￿`)));
  } catch {
    /* no IndexedDB (private mode): nothing was stored */
  }
}
