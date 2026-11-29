/* tiny IndexedDB wrapper: kv (cached data), blobs (photos waiting to upload), queue (changes waiting to sync) */
let p;
const open = () => p || (p = new Promise((res, rej) => {
  const r = indexedDB.open('df-app', 1);
  r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('kv'); d.createObjectStore('blobs'); d.createObjectStore('queue', { keyPath: 'qid', autoIncrement: true }); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
const run = (store, mode, make) => open().then(d => new Promise((res, rej) => {
  const r = make(d.transaction(store, mode).objectStore(store)); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
export const kvGet = k => run('kv', 'readonly', s => s.get(k)).catch(() => undefined);
export const kvSet = (k, v) => run('kv', 'readwrite', s => s.put(v, k)).catch(() => {});
export const blobGet = k => run('blobs', 'readonly', s => s.get(k)).catch(() => undefined);
export const blobSet = (k, v) => run('blobs', 'readwrite', s => s.put(v, k));
export const blobDel = k => run('blobs', 'readwrite', s => s.delete(k)).catch(() => {});
export const qAll = () => run('queue', 'readonly', s => s.getAll()).catch(() => []);
export const qAdd = op => run('queue', 'readwrite', s => s.add(op));
export const qDel = id => run('queue', 'readwrite', s => s.delete(id));
export const wipe = () => Promise.all(['kv', 'blobs', 'queue'].map(n => run(n, 'readwrite', s => s.clear()).catch(() => {})));
