/* App state + offline-first data layer.
   - Everything is kept in memory and in IndexedDB, so screens open instantly and work with no internet.
   - Every change is applied on screen at once and also put in a queue; the queue is sent to Supabase whenever internet is available. */
import { useSyncExternalStore, useRef } from 'react';
import { sb, configured, BUCKET, CFG } from './supabase.js';
import * as idb from './idb.js';
import { compressImage } from './compress.js';
import { announce as announce0, checkExpiry as checkExpiry0, notify } from './notify.js';
const announce = (a, b) => { try { announce0(a, b); } catch (e) { console.error(e); } };   /* a notification problem must never stop data from updating */
const checkExpiry = s => { try { checkExpiry0(s); } catch (e) { console.error(e); } };
import { uid, today, addDays, renewStart, memberCode, receiptNo, loginEmail, clean, debounce } from './util.js';

const TABLE = { plans: 'plans', shifts: 'shifts', members: 'members', payments: 'payments', history: 'plan_history' };
const DATA = () => ({ settings: {}, plans: [], shifts: [], members: [], payments: [], history: [] });
let S = { configured, ready: false, session: null, profile: null, ...DATA(), online: navigator.onLine, syncing: false, pending: 0, flash: null, photos: {}, installEvent: null, installed: false, lastSync: 0, fullAt: 0, authLost: false };
const subs = new Set();
const set = p => { S = { ...S, ...p }; subs.forEach(f => f()); };
export const getS = () => S;
const subscribe = cb => { subs.add(cb); return () => subs.delete(cb); };
export const useS = () => useSyncExternalStore(subscribe, () => S);
/* subscribe to just a few fields: the screen re-renders only when one of THOSE changes (not on 'syncing', 'pending', toasts...) */
const same = (a, b) => { if (a === b) return true; const k = Object.keys(a); if (k.length !== Object.keys(b).length) return false; for (const x of k) if (!Object.is(a[x], b[x])) return false; return true; };
export function useSlice(sel) {
  const r = useRef(null);
  return useSyncExternalStore(subscribe, () => { const n = sel(S); if (r.current && same(r.current, n)) return r.current; r.current = n; return n; });
}
const selD = s => ({ settings: s.settings, plans: s.plans, shifts: s.shifts, members: s.members, payments: s.payments, history: s.history, photos: s.photos, profile: s.profile });
export const useD = () => useSlice(selD);
export const toast = (msg, type = 'ok') => set({ flash: { id: Date.now() + Math.random(), msg, type } });
export const isOwner = () => S.profile?.role === 'owner';

const persistNow = () => {
  if (!S.profile) return Promise.resolve();
  const { settings, plans, shifts, members, payments, history, lastSync, fullAt } = S;
  return idb.kvSet('data', { gym: S.profile.gym_id, settings, plans, shifts, members, payments, history, lastSync, fullAt });
};
const persist = debounce(persistNow, 400);
let ver = 0;   /* goes up on every change made on this phone, so a slow download can never overwrite a newer local change */

/* ---------------- photos ---------------- */
const mem = new Map(); let active = 0; const wait = [];
const slot = () => new Promise(r => { const go = () => { active++; r(); }; active < 4 ? go() : wait.push(go); });
const free = () => { active--; wait.shift()?.(); };
export const photoCached = path => mem.get(path) || '';
export async function photoUrl(path) {
  if (mem.has(path)) return mem.get(path);
  const cache = await caches.open('df-photos'), key = '/__photo/' + path;
  let r = await cache.match(key);
  if (!r) {
    await slot();
    try { const { data, error } = await sb.storage.from(BUCKET).download(path); if (error || !data) throw error || new Error('no photo'); r = new Response(data, { headers: { 'Content-Type': 'image/jpeg' } }); await cache.put(key, r.clone()); }
    finally { free(); }
  }
  const url = URL.createObjectURL(await r.blob()); mem.set(path, url); return url;
}
export function queuePhoto(mid, file, old) {
  (async () => {   /* background: member is already saved */
    try {
      const blob = await compressImage(file), key = `ph-${mid}-${Date.now()}`;
      await idb.blobSet(key, blob);
      set({ photos: { ...S.photos, [mid]: URL.createObjectURL(blob) } });
      await idb.qAdd({ t: 'photo', mid, key, old: old || null });
      set({ pending: (await idb.qAll()).length }); bgRegister(); flush();
    } catch (e) { toast(e.message || 'Photo could not be processed.', 'err'); }
  })();
}

/* ---------------- queue ---------------- */
const strip = ({ created_at, updated_at, ...r }) => r;
const U = (table, row) => ({ t: 'up', table, row: strip(row) });
const P = (table, id, patch, pk = 'id') => ({ t: 'upd', table, id, patch, pk });
const D = (table, id, pk = 'id') => ({ t: 'del', table, id, pk });
const isNet = e => e && (e.status === 0 || e.status >= 500 || e.status === 429 || e.status === 408 || (!e.code && /fetch|network|load failed|timeout/i.test(e.message || '')));
const chk = r => { const e = r && r.error; if (e) throw Object.assign(new Error(e.message || 'Request failed'), { code: e.code, status: e.status ?? e.statusCode ?? r.status }); return r; };
const isAuth = e => e && (e.status === 401 || e.code === 'PGRST301' || /jwt/i.test(e.message || ''));
let flushing = null, flushAgain = false, needFull = false, retryT = null, backoff = 4000;
const MAX_TRY = 6;   /* a change the server keeps refusing is tried this many times, then moved to a 'dead' list (never silently lost, never blocks the rest) */
const withLock = (name, fn) => (typeof navigator !== 'undefined' && navigator.locks && navigator.locks.request ? navigator.locks.request(name, fn) : fn());
const isDup = e => e && (String(e.statusCode) === '409' || e.status === 409 || /already exists|duplicate/i.test(e.message || ''));

/* ask the phone to sync even if the app gets closed (Android Chrome / installed app). The service worker does it in the background. */
export async function bgRegister() {
  try {
    if (!('serviceWorker' in navigator)) return;
    const reg = await navigator.serviceWorker.getRegistration(); if (!reg) return;
    if (reg.sync) await reg.sync.register('df-sync');
    if (reg.periodicSync && !bgRegister.p) { bgRegister.p = 1; await reg.periodicSync.register('df-sync-p', { minInterval: 12 * 3600 * 1000 }); }
  } catch {}
}
/* the background worker has no access to this file's settings, so the few things it needs are copied to IndexedDB */
const mirrorCfg = () => { if (S.profile && configured) idb.kvSet('cfg', { url: CFG.url, key: CFG.key, bucket: BUCKET, gym: S.profile.gym_id }); };

async function runOp(op) {
  if (!S.profile) throw Object.assign(new Error('Signed out'), { status: 0 });
  const gym = S.profile.gym_id;
  if (op.t === 'up') chk(await sb.from(op.table).upsert(op.row, { onConflict: 'id', ignoreDuplicates: true }));
  else if (op.t === 'upd') chk(await sb.from(op.table).update(op.patch).eq(op.pk || 'id', op.id));
  else if (op.t === 'del') chk(await sb.from(op.table).delete().eq(op.pk || 'id', op.id));
  else if (op.t === 'rmobj') chk(await sb.storage.from(BUCKET).remove([op.path]));
  else if (op.t === 'photo') {
    const blob = await idb.blobGet(op.key); if (!blob) return;
    const path = `${gym}/${op.key}.jpg`;   /* same path on every retry: a retry can never leave a second copy behind */
    const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (up.error && !isDup(up.error)) chk(up);
    const { data } = chk(await sb.from('members').update({ photo: path }).eq('id', op.mid).select('id'));
    if (!data?.length) { await sb.storage.from(BUCKET).remove([path]); }
    else {
      if (op.old) await sb.storage.from(BUCKET).remove([op.old]);
      try { (await caches.open('df-photos')).put('/__photo/' + path, new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } })); } catch {}
      set({ members: S.members.map(m => m.id === op.mid ? { ...m, photo: path } : m) }); persist();
    }
    await idb.blobDel(op.key); const ph = { ...S.photos }; delete ph[op.mid]; set({ photos: ph });
  }
}

async function bury(op, e) {
  try { const d = (await idb.kvGet('dead')) || []; d.push({ op, err: e.message || 'unknown', at: Date.now() }); await idb.kvSet('dead', d.slice(-50)); } catch {}
  if (op.t === 'photo') { await idb.blobDel(op.key); const ph = { ...S.photos }; delete ph[op.mid]; set({ photos: ph }); }
}

/* sends the waiting changes one by one, oldest first. Returns why it stopped: done | net | auth | retry | stop */
async function drain() {
  let authTry = 0;
  for (;;) {
    if (!S.profile) return 'stop';
    const q = await idb.qAll(); set({ pending: q.length });
    if (!q.length) return 'done';
    const op = q[0];
    try { await runOp(op); }
    catch (e) {
      if (isNet(e)) return 'net';
      if (isAuth(e)) {
        if (++authTry > 2) { set({ authLost: true }); return 'auth'; }
        const r = await sb.auth.refreshSession().catch(x => ({ error: x }));
        if (r?.data?.session) { set({ session: r.data.session, authLost: false }); continue; }
        if (r?.error && isNet(r.error)) return 'net';
        set({ authLost: true }); return 'auth';
      }
      op.tries = (op.tries || 0) + 1; op.err = e.message || 'unknown';
      if (op.tries < MAX_TRY) { await idb.qPut(op); return 'retry'; }
      await bury(op, e); needFull = true; toast('Sync error: ' + op.err + ' — one change could not be saved.', 'err');
    }
    await idb.qDel(op.qid);
  }
}

function retrySoon() {
  if (retryT) return;
  retryT = setTimeout(() => { retryT = null; if (S.pending > 0 && S.online && !S.authLost) syncNow().catch(() => {}); }, backoff);
  backoff = Math.min(backoff * 2, 60000);
}

export function flush() {
  if (!sb || !S.online || !S.profile || !S.session) return Promise.resolve();
  if (flushing) { flushAgain = true; return flushing; }   /* a change added while sending is picked up by the same run, never left waiting */
  flushing = withLock('df-flush', async () => {   /* the lock also keeps the background worker and the open app from sending the same change twice */
    let r = 'done';
    try { do { flushAgain = false; r = await drain(); } while (flushAgain && r === 'done'); }
    catch (e) { console.error(e); r = 'retry'; }
    finally { flushing = null; }
    const left = (await idb.qAll()).length; set({ pending: left });
    if (!left) backoff = 4000;
    else if (r === 'net' || r === 'retry') { retrySoon(); bgRegister(); }
  }).catch(e => { console.error(e); flushing = null; });
  return flushing;
}

/* ---------------- pulling data (cached, incremental) ---------------- */
async function fetchAll(table, gym, since) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    let q = sb.from(table).select('*').eq('gym_id', gym).order(since ? 'updated_at' : 'id').range(from, from + 999);
    if (since) q = q.gte('updated_at', since);
    const { data, error } = await q; if (error) throw error;
    out.push(...data); if (data.length < 1000) break;
  }
  return out;
}
const maxUpd = rows => rows.reduce((m, r) => (r.updated_at && r.updated_at > m ? r.updated_at : m), '');
const merge = (a, rows) => { const m = new Map(a.map(x => [x.id, x])); rows.forEach(r => m.set(r.id, r)); return [...m.values()]; };
let pulling = null;
export function pull(full = false) {
  if (pulling) return pulling;
  if (!sb || !S.online || !S.profile || !S.session || S.pending > 0) return Promise.resolve();
  pulling = (async () => {
    set({ syncing: true }); const v0 = ver; let again = false;
    try {
      const gym = S.profile.gym_id, all = full || needFull || !S.fullAt || Date.now() - S.fullAt > 864e5;
      const cur = await sb.auth.getSession().catch(e => ({ error: e }));   /* no login ≠ account removed: never log out or wipe because of a dropped session */
      if (!cur?.data?.session) { if (!(cur?.error && isNet(cur.error))) set({ authLost: true }); return; }
      const pr = await sb.from('profiles').select('*').eq('id', S.profile.id).maybeSingle();
      if (!pr.error && (!pr.data || pr.data.status !== 'active')) { toast('This account is no longer active.', 'err'); await signOut(true); return; }
      if (pr.data) { idb.kvSet('profile', pr.data); if (pr.data.role !== S.profile.role) set({ profile: pr.data }); }
      const [gs, plans, shifts, members] = await Promise.all([sb.from('gym_settings').select('*').eq('gym_id', gym).maybeSingle(), fetchAll('plans', gym), fetchAll('shifts', gym), fetchAll('members', gym)]);
      if (gs.error) throw gs.error;
      let payments, history;
      const sP = !all && maxUpd(S.payments), sH = !all && maxUpd(S.history);
      if (all || !sP || !sH) { [payments, history] = await Promise.all([fetchAll('payments', gym), fetchAll('plan_history', gym)]); }
      else { const [a, b] = await Promise.all([fetchAll('payments', gym, sP), fetchAll('plan_history', gym, sH)]); payments = merge(S.payments, a); history = merge(S.history, b); }
      if (ver !== v0 || S.pending > 0) { again = true; return; }   /* something changed on this phone while downloading: keep it, download again */
      const ids = new Set(members.map(m => m.id));   /* a deleted member's payments / plans must disappear too (incremental download never removes rows) */
      const nx = { settings: gs.data || S.settings, plans, shifts, members, payments: payments.filter(p => ids.has(p.member_id)), history: history.filter(h => ids.has(h.member_id)) };
      if (S.lastSync) announce(S, nx);
      set({ ...nx, lastSync: Date.now(), fullAt: all ? Date.now() : S.fullAt, authLost: false }); needFull = false; persist(); checkExpiry(S);
    } catch (e) { if (isAuth(e)) set({ authLost: true }); else console.error(e); }
    finally { pulling = null; set({ syncing: false }); if (again) setTimeout(() => { if (!flushing) pull(); }, 600); }
  })();
  return pulling;
}
let lastTry = 0;
export async function syncNow(full = false) {
  if (!S.online || !S.profile) return;
  lastTry = Date.now(); live(); await flush(); await pull(full);
}

/* ---------------- live updates: other phones' changes appear by themselves ----------------
   Needs supabase/realtime.sql to be run once. Without it the app still refreshes every 30 seconds. */
let rt = null, rtGym = null, rtOk = false;
const pullSoon = debounce(() => { if (!flushing) pull(); }, 700);
function live() {
  if (!sb || !S.online || !S.profile || !S.session || S.session.offline) return;
  if (rt && rtGym === S.profile.gym_id) return;
  stopLive(); rtGym = S.profile.gym_id;
  try {
    const ch = sb.channel('gym-' + rtGym);
    ['members', 'payments', 'plan_history', 'plans', 'shifts', 'gym_settings'].forEach(t => ch.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `gym_id=eq.${rtGym}` }, pullSoon));
    ch.subscribe(st => { rtOk = st === 'SUBSCRIBED'; if (rtOk) pullSoon(); });
    rt = ch;
  } catch { rt = null; }
}
function stopLive() { try { if (rt) sb.removeChannel(rt); } catch {} rt = null; rtGym = null; rtOk = false; }

/* ---------------- start up / auth ---------------- */
async function restorePendingPhotos() {
  const ph = {};
  for (const op of await idb.qAll()) if (op.t === 'photo') { const b = await idb.blobGet(op.key); if (b) ph[op.mid] = URL.createObjectURL(b); }
  set({ photos: ph });
}
export async function boot() {
  try { await bootInner(); } catch (e) { console.error(e); } finally { if (!S.ready) set({ ready: true }); }
}
async function bootInner() {
  if (!sb) { set({ ready: true }); return; }
  addEventListener('online', () => { const n = S.pending; backoff = 4000; set({ online: true }); syncNow().then(() => { if (n > 0 && S.pending === 0) notify('Back online', `${n} change${n > 1 ? 's' : ''} synced.`, { tag: 'df-online' }); }).catch(() => {}); });
  addEventListener('offline', () => set({ online: false }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { persistNow(); if (S.pending > 0) bgRegister(); } });
  addEventListener('pagehide', () => { persistNow(); if (S.pending > 0) bgRegister(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastTry > 5000) syncNow(); });
  addEventListener('focus', () => { if (Date.now() - lastTry > 5000) syncNow(); });
  setInterval(() => {
    if (S.pending > 0 && S.online && !flushing && !retryT && !S.authLost) { syncNow().catch(() => {}); return; }   /* waiting changes are always retried, even in the background */
    if (document.visibilityState === 'visible' && Date.now() - lastTry > (rtOk ? 120000 : 30000)) syncNow().catch(() => {});
  }, 10000);
  try { navigator.serviceWorker?.addEventListener('message', e => { if (e.data && e.data.type === 'df-sync') syncNow().catch(() => {}); }); } catch {}   /* background worker asks the open app to sync */
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); try { localStorage.removeItem('df-inst'); } catch {} set({ installEvent: e, installed: false }); });
  addEventListener('appinstalled', () => { try { localStorage.setItem('df-inst', '1'); } catch {} set({ installEvent: null, installed: true }); });
  sb.auth.onAuthStateChange((ev, sess) => { if (ev === 'SIGNED_OUT') set({ session: null }); else if (sess) set({ session: sess, authLost: false }); });

  const prof = await idb.kvGet('profile'), cached = await idb.kvGet('data');
  let sess = null;
  try { sess = (await Promise.race([sb.auth.getSession(), new Promise(r => setTimeout(() => r({ data: {} }), 2500))])).data?.session || null; } catch {}
  const stored = !!localStorage.getItem('df-auth') || !!(await idb.kvGet('auth:df-auth'));
  if (!sess && stored && prof && cached) sess = { offline: true };   /* opened with no internet: keep using the saved login */
  if (sess && prof && cached && cached.gym === prof.gym_id) {
    set({ session: sess, profile: prof, ...pickData(cached), lastSync: cached.lastSync || 0, fullAt: cached.fullAt || 0, ready: true, pending: (await idb.qAll()).length });
    restorePendingPhotos().catch(() => {}); mirrorCfg(); syncNow().catch(() => {}); if (S.pending > 0) bgRegister();
  } else if (sess && !sess.offline) {
    const pr = await sb.from('profiles').select('*').eq('id', sess.user.id).maybeSingle();
    if (pr.data && pr.data.status === 'active') { await idb.kvSet('profile', pr.data); set({ session: sess, profile: pr.data }); mirrorCfg(); await pull(true); }
    set({ ready: true });
  } else set({ ready: true });
}
const pickData = c => ({ settings: c.settings || {}, plans: c.plans || [], shifts: c.shifts || [], members: c.members || [], payments: c.payments || [], history: c.history || [] });

export async function signIn(gym, user, pass) {
  let lk = {}; try { lk = JSON.parse(localStorage.getItem('df-lock') || '{}') || {}; } catch {}
  if (lk.until > Date.now()) throw new Error(`Too many failed attempts. Try again in ${Math.ceil((lk.until - Date.now()) / 60000)} minute(s).`);
  const { data, error } = await sb.auth.signInWithPassword({ email: loginEmail(gym, user), password: pass });
  if (error) {
    if (isNet(error) || /fetch|network/i.test(error.message)) throw new Error('No internet. The first login needs internet.');
    const n = (lk.n || 0) + 1; localStorage.setItem('df-lock', JSON.stringify(n >= 5 ? { n: 0, until: Date.now() + 15 * 60000 } : { n, until: 0 }));
    throw new Error('Invalid Gym ID, username or password.');
  }
  localStorage.removeItem('df-lock');
  const pr = await sb.from('profiles').select('*').eq('id', data.user.id).maybeSingle();
  if (!pr.data || pr.data.status !== 'active') { await sb.auth.signOut(); throw new Error('This account is not active. Please contact the owner.'); }
  const old = await idb.kvGet('profile');
  if (old && old.gym_id !== pr.data.gym_id) await wipeLocal();
  await idb.kvSet('profile', pr.data);
  set({ session: data.session, profile: pr.data, ...(old && old.gym_id === pr.data.gym_id ? {} : DATA()) });
  mirrorCfg(); await pull(true); flush(); live();
}
async function wipeLocal() { await idb.wipe(); try { await caches.delete('df-photos'); } catch {} mem.clear(); }
export async function signOut(force = false) {
  stopLive();
  try { await sb.auth.signOut(); } catch {}
  try { localStorage.removeItem('df-auth'); sessionStorage.removeItem('dfxp'); } catch {}
  await idb.kvDel('auth:df-auth');   /* offline sign-out cannot reach the server: remove the saved login here */
  await wipeLocal();
  set({ session: null, profile: null, ...DATA(), pending: 0, photos: {}, lastSync: 0, fullAt: 0, authLost: false });
  needFull = false; backoff = 4000;
}

/* ---------------- changes (all work offline) ---------------- */
function draft(fn) {
  const d = { settings: S.settings, plans: S.plans, shifts: S.shifts, members: S.members, payments: S.payments, history: S.history };
  fn({
    put: (k, row) => { d[k] = d[k].some(x => x.id === row.id) ? d[k].map(x => x.id === row.id ? { ...x, ...row } : x) : [...d[k], row]; },
    patch: (k, id, p) => { d[k] = d[k].map(x => x.id === id ? { ...x, ...p } : x); },
    patchAll: (k, test, p) => { d[k] = d[k].map(x => test(x) ? { ...x, ...p } : x); },
    del: (k, test) => { d[k] = d[k].filter(x => !test(x)); },
    settings: p => { d.settings = { ...d.settings, ...p }; },
  });
  ver++; announce(S, d); set(d);
}
async function commit(local, ops) {
  for (const o of ops) await idb.qAdd(o);   /* saved on the phone first: if this fails, nothing changes on screen */
  draft(local); await persistNow();
  set({ pending: (await idb.qAll()).length });
  bgRegister();   /* if the app is closed before internet comes back, the phone finishes the sync by itself */
  flush().catch(() => {}).then(() => pull()).catch(() => {});
}
const need = () => { if (!S.profile) throw new Error('Please sign in again.'); return S.profile.gym_id; };
const owner = what => { if (!isOwner()) throw new Error(`Only the owner can ${what}.`); };
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && addDays(s, 0) === s;
const activePlan = id => S.plans.find(p => p.id === id && p.status === 'active');
export const shiftOk = (sid, except = null) => {
  if (!sid) return true;
  const s = S.shifts.find(x => x.id === sid && x.status === 'active'); if (!s) return false;
  if (!(s.capacity > 0)) return true;
  return S.members.filter(m => m.shift_id === sid && !m.inactive && m.id !== except).length < s.capacity;
};
const nowIso = () => new Date().toISOString();

export async function addMember(f) {
  const gym = need(), plan = activePlan(f.planId), name = f.name.trim(), phone = f.phone.trim();
  if (!name || !phone) throw new Error('Name and phone are required.');
  if (!plan || !validDate(f.start) || !['cash', 'online', 'qr'].includes(f.pm)) throw new Error('Please choose a valid plan, start date and payment method.');
  if (!shiftOk(f.shiftId || null)) throw new Error('Selected shift is full or unavailable.');
  const exp = addDays(f.start, plan.duration_days - 1), mid = uid(), pid = uid(), t = nowIso();
  const m = { id: mid, gym_id: gym, member_code: memberCode(), client_name: name, phone, alternate_phone: f.alt?.trim() || null, id_number: f.idn?.trim() || null, current_plan_id: plan.id, plan_start_date: f.start, plan_expiry_date: exp, plan_amount: plan.amount, inactive: false, shift_id: f.shiftId || null, photo: null, created_at: t };
  const pay = { id: pid, gym_id: gym, member_id: mid, plan_id: plan.id, amount: plan.amount, payment_method: f.pm, payment_status: 'paid', payment_note: 'Initial membership payment', receipt: receiptNo(), paid_at: t, created_at: t };
  const h = { id: uid(), gym_id: gym, member_id: mid, plan_id: plan.id, plan_name: plan.plan_name, duration_days: plan.duration_days, amount: plan.amount, start_date: f.start, expiry_date: exp, payment_id: pid, status: 'active', created_at: t };
  await commit(d => { d.put('members', m); d.put('payments', pay); d.put('history', h); }, [U('members', m), U('payments', pay), U('plan_history', h)]);
  if (f.photo) queuePhoto(mid, f.photo, null);
  return mid;
}

export async function renewMember(f) {
  const gym = need(), m = S.members.find(x => x.id === f.mid), plan = activePlan(f.planId);
  if (!m) throw new Error('Member not found.');
  let sd, paidAt = nowIso();
  if (S.settings.auto_renew_date) sd = renewStart(m.plan_expiry_date, today());
  else {
    if (!validDate(f.fee)) throw new Error('Please choose the date the fee was paid.');
    if (f.fee > today()) throw new Error('Fee payment date cannot be in the future.');
    sd = renewStart(m.plan_expiry_date, f.fee);
    if (f.fee !== today()) { const n = new Date(); paidAt = new Date(`${f.fee}T${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}:00`).toISOString(); }
  }
  if (!plan || !['cash', 'online', 'qr'].includes(f.pm)) throw new Error('Please choose a valid plan and payment method.');
  const exp = addDays(sd, plan.duration_days - 1), pid = uid();
  const pay = { id: pid, gym_id: gym, member_id: m.id, plan_id: plan.id, amount: plan.amount, payment_method: f.pm, payment_status: 'paid', payment_note: f.note?.trim() || 'Membership renewal', receipt: receiptNo(), paid_at: paidAt, created_at: nowIso() };
  const h = { id: uid(), gym_id: gym, member_id: m.id, plan_id: plan.id, plan_name: plan.plan_name, duration_days: plan.duration_days, amount: plan.amount, start_date: sd, expiry_date: exp, payment_id: pid, status: 'active', created_at: nowIso() };
  const mp = { current_plan_id: plan.id, plan_start_date: sd, plan_expiry_date: exp, plan_amount: plan.amount };
  const olds = S.history.filter(x => x.member_id === m.id && x.status === 'active');
  await commit(d => { d.patchAll('history', x => x.member_id === m.id && x.status === 'active', { status: 'expired' }); d.patch('members', m.id, mp); d.put('payments', pay); d.put('history', h); },
    [...olds.map(x => P('plan_history', x.id, { status: 'expired' })), P('members', m.id, mp), U('payments', pay), U('plan_history', h)]);
  return exp;
}

export async function editMember(f) {
  need(); const m = S.members.find(x => x.id === f.mid);
  if (!m) throw new Error('Member not found.');
  const name = f.name.trim(), phone = f.phone.trim();
  if (!name || !phone) throw new Error('Name and phone are required.');
  if (!f.inactive && f.shiftId !== (m.shift_id || '') && !shiftOk(f.shiftId || null, m.id)) throw new Error('Selected shift is full or unavailable.');
  const p = { client_name: name, phone, alternate_phone: f.alt?.trim() || null, id_number: f.idn?.trim() || null, shift_id: f.shiftId || null, inactive: !!f.inactive };
  const ops = [], rm = f.rmPhoto && !f.photo && m.photo;
  if (rm) { p.photo = null; }
  await commit(d => d.patch('members', m.id, p), [P('members', m.id, p), ...(rm ? [{ t: 'rmobj', path: m.photo }] : [])]);
  if (f.photo) queuePhoto(m.id, f.photo, m.photo);
}

export async function changePlan(f) {
  const gym = need(), m = S.members.find(x => x.id === f.mid), plan = activePlan(f.planId);
  if (!m) throw new Error('Member not found.');
  if (!plan || !validDate(f.start)) throw new Error('Please choose a valid plan and start date.');
  const exp = addDays(f.start, plan.duration_days - 1), mp = { current_plan_id: plan.id, plan_start_date: f.start, plan_expiry_date: exp, plan_amount: plan.amount };
  const act = S.history.filter(x => x.member_id === m.id && x.status === 'active').sort((a, b) => (a.start_date < b.start_date ? 1 : -1))[0];
  const hp = act && { plan_id: plan.id, plan_name: plan.plan_name, duration_days: plan.duration_days, amount: plan.amount, start_date: f.start, expiry_date: exp };
  const ops = [P('members', m.id, mp)]; if (act) ops.push(P('plan_history', act.id, hp));
  let pay = null;
  if (f.pay) {
    const pm = ['cash', 'online', 'qr'].includes(f.pm) ? f.pm : 'cash', amt = f.pamt !== '' && f.pamt != null ? Math.max(0, Number(f.pamt) || 0) : plan.amount;
    pay = { id: uid(), gym_id: gym, member_id: m.id, plan_id: plan.id, amount: amt, payment_method: pm, payment_status: 'paid', payment_note: 'Plan changed to ' + plan.plan_name, receipt: receiptNo(), paid_at: nowIso(), created_at: nowIso() };
    ops.push(U('payments', pay));
  }
  await commit(d => { d.patch('members', m.id, mp); if (act) d.patch('history', act.id, hp); if (pay) d.put('payments', pay); }, ops);
  return exp;
}

export async function deleteMember(mid) {
  owner('delete members'); const m = S.members.find(x => x.id === mid); if (!m) throw new Error('Member not found.');
  await commit(d => { d.del('members', x => x.id === mid); d.del('payments', x => x.member_id === mid); d.del('history', x => x.member_id === mid); }, [D('plan_history', mid, 'member_id'), D('payments', mid, 'member_id'), D('members', mid), ...(m.photo ? [{ t: 'rmobj', path: m.photo }] : [])]);
}

export async function saveShift(f) {
  owner('manage shifts'); const gym = need(), nm = f.name.trim();
  if (!nm || !f.start || !f.end) throw new Error('Shift name, start and end time are required.');
  const row = { shift_name: nm, start_time: f.start.slice(0, 5) + ':00', end_time: f.end.slice(0, 5) + ':00', capacity: Math.max(0, parseInt(f.cap) || 0) };
  if (f.id) await commit(d => d.patch('shifts', f.id, row), [P('shifts', f.id, row)]);
  else { const r = { id: uid(), gym_id: gym, status: 'active', ...row, created_at: nowIso() }; await commit(d => d.put('shifts', r), [U('shifts', r)]); }
}
export async function deleteShift(id) {
  owner('manage shifts');
  await commit(d => { d.del('shifts', x => x.id === id); d.patchAll('members', m => m.shift_id === id, { shift_id: null }); }, [P('members', id, { shift_id: null }, 'shift_id'), D('shifts', id)]);
}
export async function savePlan(f) {
  owner('manage plans'); const gym = need(), nm = f.name.trim(), days = parseInt(f.days) || 0;
  if (!nm || days <= 0) throw new Error('Plan name and valid days are required.');
  const row = { plan_name: nm, duration_days: days, amount: Math.max(0, Number(f.amount) || 0) };
  if (f.id) await commit(d => d.patch('plans', f.id, row), [P('plans', f.id, row)]);
  else { const r = { id: uid(), gym_id: gym, status: 'active', ...row, created_at: nowIso() }; await commit(d => d.put('plans', r), [U('plans', r)]); }
}
export async function removePlan(id) { owner('manage plans'); await commit(d => d.patch('plans', id, { status: 'inactive' }), [P('plans', id, { status: 'inactive' })]); }
export async function saveSettings(p) {
  owner('change settings'); const gym = need();
  const row = { gym_name: p.gym_name?.trim() || 'DOON FITNESS', phone: p.phone?.trim() || null, email: p.email?.trim() || null, address: p.address?.trim() || null, upi_id: p.upi?.trim() || null };
  await commit(d => d.settings(row), [P('gym_settings', gym, row, 'gym_id')]);
}
export async function toggleSetting(col, on) {
  owner('change settings'); if (!['auto_renew_date', 'expired_popup'].includes(col)) throw new Error('Unknown setting.');
  await commit(d => d.settings({ [col]: on }), [P('gym_settings', need(), { [col]: on }, 'gym_id')]);
}
export async function changePassword(oldPw, newPw) {
  if (!S.online) throw new Error('Internet is needed to change the password.');
  const email = S.session?.user?.email || loginEmail(S.profile.gym_id, S.profile.username);
  const chk = await sb.auth.signInWithPassword({ email, password: oldPw });
  if (chk.error) throw new Error('Current password is incorrect.');
  const { error } = await sb.auth.updateUser({ password: newPw });
  if (error) throw new Error(error.message || 'Could not change the password.');
}
export const installApp = async () => { const e = S.installEvent; if (!e) return false; e.prompt(); await e.userChoice.catch(() => {}); set({ installEvent: null }); return true; };
