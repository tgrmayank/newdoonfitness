/* tiny IndexedDB wrapper: kv (cached data), blobs (photos waiting to upload), queue (changes waiting to sync) */
let p;
const open = () => p || (p = new Promise((res, rej) => {
  const r = indexedDB.open('df-app', 1);
  r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('kv'); d.createObjectStore('blobs'); d.createObjectStore('queue', { keyPath: 'qid', autoIncrement: true }); };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); p = null; }; res(r.result); }; r.onerror = () => { p = null; rej(r.error); }; r.onblocked = () => { p = null; rej(new Error('Database is busy')); };
}));
/* writes finish only when the whole transaction is saved, so a full disk / abort is reported instead of lost silently */
const run = (store, mode, make) => open().then(d => new Promise((res, rej) => {
  const tx = d.transaction(store, mode), r = make(tx.objectStore(store));
  if (mode === 'readwrite') { tx.oncomplete = () => res(r.result); tx.onerror = tx.onabort = () => rej(tx.error || r.error); }
  else { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }
}));
export const kvGet = k => run('kv', 'readonly', s => s.get(k)).catch(() => undefined);
export const kvSet = (k, v) => run('kv', 'readwrite', s => s.put(v, k)).catch(() => {});
export const kvDel = k => run('kv', 'readwrite', s => s.delete(k)).catch(() => {});
export const blobGet = k => run('blobs', 'readonly', s => s.get(k)).catch(() => undefined);
export const blobSet = (k, v) => run('blobs', 'readwrite', s => s.put(v, k));
export const blobDel = k => run('blobs', 'readwrite', s => s.delete(k)).catch(() => {});
export const qAll = () => run('queue', 'readonly', s => s.getAll()).catch(() => []);
export const qAdd = op => run('queue', 'readwrite', s => s.add(op));
export const qDel = id => run('queue', 'readwrite', s => s.delete(id));
/* keep an op in the queue but remember how many times it failed (so one bad change can never block or silently vanish) */
export const qPut = op => run('queue', 'readwrite', s => s.put(op));
/* logout / other gym: clear everything except the saved login (that is removed by sign-out itself) */
export const wipe = async () => {
  const keys = await run('kv', 'readonly', s => s.getAllKeys()).catch(() => []);
  await Promise.all(keys.filter(k => !String(k).startsWith('auth:')).map(k => kvDel(k)));
  await Promise.all(['blobs', 'queue'].map(n => run(n, 'readwrite', s => s.clear()).catch(() => {})));
};
