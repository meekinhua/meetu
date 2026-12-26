/** Recent edits, kept only in this browser. */
export type Draft = { id: number; blob: Blob; thumb: Blob; at: number };
const db = new Promise<IDBDatabase>((r, n) => { const q = indexedDB.open('dewlight', 1); q.onupgradeneeded = () => q.result.createObjectStore('drafts', { keyPath: 'id' }); q.onsuccess = () => r(q.result); q.onerror = () => n(q.error); });
const op = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => { const s = (await db).transaction('drafts', mode).objectStore('drafts'); return new Promise<T>((r, n) => { const q = f(s); q.onsuccess = () => r(q.result); q.onerror = () => n(q.error); }); };
export const drafts = async () => ((await op('readonly', s => s.getAll())) as Draft[]).sort((a, b) => b.at - a.at);
export const putDraft = async (d: Draft) => { await op('readwrite', s => s.put(d)); for (const o of (await drafts()).slice(12)) await delDraft(o.id); };
export const delDraft = (id: number) => op('readwrite', s => s.delete(id));
