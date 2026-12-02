import { createClient } from '@supabase/supabase-js';
import { kvGet, kvSet, kvDel } from './idb.js';
const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = !!(url && key);
export const CFG = { url, key };
/* Login is kept in localStorage AND in IndexedDB. IndexedDB is the copy the background sync worker can read and refresh
   while the app is closed, so the app always reads IndexedDB first (it is never older than localStorage). */
const exp = v => { try { return Number(JSON.parse(v).expires_at) || 0; } catch { return -1; } };
const authStorage = {
  /* use whichever saved login is newer (the background worker may have refreshed it while the app was closed) */
  async getItem(k) {
    const a = await kvGet('auth:' + k); let b = null; try { b = localStorage.getItem(k); } catch {}
    const x = typeof a === 'string' && a ? a : null;
    if (x && b) return exp(x) >= exp(b) ? x : b;
    return x || b || null;
  },
  async setItem(k, v) { try { localStorage.setItem(k, v); } catch {} await kvSet('auth:' + k, v); },
  async removeItem(k) { try { localStorage.removeItem(k); } catch {} await kvDel('auth:' + k); },
};
/* The anon key is public by design: all real protection is Row Level Security in the database (supabase/schema.sql). */
export const sb = configured ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'df-auth', storage: authStorage } }) : null;
export const BUCKET = 'member-photos';
