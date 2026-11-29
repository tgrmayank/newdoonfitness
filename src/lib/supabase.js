import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = !!(url && key);
/* The anon key is public by design: all real protection is Row Level Security in the database (supabase/schema.sql). */
export const sb = configured ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'df-auth' } }) : null;
export const BUCKET = 'member-photos';
