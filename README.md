# DOON FITNESS – Supabase + Vercel (PWA)

Purana PHP/MySQL app ab **Vite + React + Supabase** me hai. GitHub se Vercel par deploy hota hai, phone me app ki tarah install hota hai aur **bina internet ke bhi chalta hai** (data internet aate hi apne aap sync).

> Purani `.env` (InfinityFree DB password) is project me **nahi** hai. Wo zip GitHub par kabhi upload mat karna aur InfinityFree ka DB password change kar dena.

## 1. Supabase setup (10 min)
1. supabase.com → **New project** (region: Mumbai / Singapore).
2. **SQL Editor → New query** → `supabase/schema.sql` ka poora text paste → **Run**.
3. Naye query me owner account banao (apni details daalo):
   ```sql
   select public.create_login('doonfitness','DOON FITNESS','owner','StrongPass@123','Owner Name','owner');
   ```
   Login page par: **Gym ID** = `doonfitness`, **Username** = `owner`, **Password** = jo daala. Staff ke liye wahi function, last argument `'staff'`.
4. **Authentication → Sign In / Providers → "Allow new users to sign up" = OFF** (zaroori: bahar se koi account na bana sake).
5. **Project Settings → API** se 2 cheezein copy karo: **Project URL** aur **anon public key**. (`service_role` key kahin mat daalna.)

## 2. GitHub
```bash
git init && git add . && git commit -m "DOON FITNESS"
git branch -M main && git remote add origin https://github.com/<you>/doon-fitness.git && git push -u origin main
```
`.gitignore` me `.env` already hai.

## 3. Vercel
1. vercel.com → **Add New → Project** → GitHub repo import (Framework: Vite auto).
2. **Environment Variables** me daalo (Production + Preview):
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = anon public key
3. **Deploy**. Baad me key badli to Vercel me update karke **Redeploy**.

## 4. App install (PWA)
Site kholo → **Settings → Download / Install app**. Android/Chrome: install popup. iPhone: Safari → Share → *Add to Home Screen*. Ek baar online khol lo, phir offline bhi khulta hai.

## Kya-kya milta hai
| Feature | Kaise |
|---|---|
| **Security** | Row Level Security: sirf login user, sirf apne gym ka data. Plans, shifts, settings, delete = sirf **owner**. Public signup band. DB me length/value checks. Vercel par CSP, HSTS, no-iframe headers. 5 galat login ke baad 15 min lock + Supabase ka apna rate limit. Photos private bucket me. |
| **Offline + sync** | Pura data phone me (IndexedDB). Offline me member add / renew / edit sab chalta hai; changes queue me rehte hain aur internet aate hi Supabase par chale jaate hain. Top par "Offline / N waiting" bar dikhta hai. |
| **Fast + cache** | App files service worker se cache (instant open). Data ka incremental sync (sirf badla hua), 60 sec auto-refresh, focus par refresh. Static files 1 saal immutable cache. |
| **Photo auto-shrink** | Member save hote hi ho jata hai; photo background me ~720px JPEG banke **~40–120 KB** (max 1 MB, bucket par bhi 1 MB limit) hoti hai, phir upload. Offline ho to baad me upload. |
| **Install button** | Settings me. |

## Dhyan rakho
- **Pehla login** internet se hona chahiye. Uske baad offline chalega.
- Do phones par ek hi record offline badla to jo baad me sync hua wo jeeta (last write wins).
- Logout karne par us phone ka local data hat jata hai (unsynced changes ho to warning aati hai).
- Purana MySQL data import chahiye to batao: members/payments ka import script bana denge.
- Local chalane ke liye: `cp .env.example .env.local` → values bharo → `npm install && npm run dev`.
