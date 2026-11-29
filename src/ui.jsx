import { useEffect, useState, useSyncExternalStore } from 'react';
import ICONS from './icons.js';
import { photoUrl, useS } from './lib/store.js';
import { initial, inr, tm as tmx } from './lib/util.js';

const EXTRA = {
  download: '<path d="M12 3v12M7 11l5 5 5-5M4 20h16"/>',
  wifioff: '<path d="M2 8.8a15 15 0 0120 0M5 12.5a10 10 0 0114 0M8.5 16a5 5 0 017 0M12 20h.01M3 3l18 18"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
};
const ALL = { ...ICONS, ...EXTRA };
const FILTER = '<filter id="lg" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.011 0.03" numOctaves="2" seed="4" result="n"/><feGaussianBlur in="n" stdDeviation="1.4" result="nb"/><feDisplacementMap in="SourceGraphic" in2="nb" scale="24" xChannelSelector="R" yChannelSelector="G"/></filter>';
const SPRITE = '<defs>' + FILTER + Object.entries(ALL).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join('') + '</defs>';
export const Sprite = () => <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: SPRITE }} />;
export const Ic = ({ n }) => <svg className="i" aria-hidden="true"><use href={`#i-${n}`} /></svg>;

/* ---------- hash router: #/members?st=due ---------- */
const parse = () => { const h = location.hash.replace(/^#/, '') || '/'; const [p, q = ''] = h.split('?'); return { path: p || '/', q: new URLSearchParams(q), raw: h }; };
let cur = parse(); const rs = new Set();
addEventListener('hashchange', () => { cur = parse(); rs.forEach(f => f()); scrollTo(0, 0); });
export const useRoute = () => useSyncExternalStore(cb => { rs.add(cb); return () => rs.delete(cb); }, () => cur);
export const go = to => { location.hash = to; };
export const A = ({ to, children, ...p }) => <a href={'#' + to} {...p}>{children}</a>;

/* ---------- theme (dark / colour / liquid) ---------- */
const H = document.documentElement;
const TC = { emerald: '#0f4c3a', ocean: '#0f3f8a', violet: '#43208f', sunset: '#a8420d', rose: '#8f1a4f', night: '#000000', glass: '#dbe8ff' };
export const THEMES = { emerald: ['Emerald', '#0f4c3a', '#1b7c63'], ocean: ['Ocean', '#0f3f8a', '#2a7fe0'], violet: ['Violet', '#43208f', '#8b5cf0'], sunset: ['Sunset', '#a8420d', '#f08030'], rose: ['Rose', '#8f1a4f', '#e24a85'], night: ['Night', '#000000', '#0e9e89'], glass: ['Liquid Glass', '#2f6bff', '#a9c8ff'] };
let tv = 0; const ts = new Set(); const bump = () => { tv++; ts.forEach(f => f()); };
export const useTheme = () => { useSyncExternalStore(cb => { ts.add(cb); return () => ts.delete(cb); }, () => tv); return { dk: H.classList.contains('dk'), lq: H.classList.contains('lq'), th: H.getAttribute('data-theme') || 'emerald' }; };
export const toggleDark = () => { H.classList.toggle('dk'); try { localStorage.dk = H.classList.contains('dk') ? 1 : ''; } catch {} bump(); };
export const toggleLiquid = () => { H.classList.toggle('lq'); try { localStorage.lq = H.classList.contains('lq') ? 1 : ''; } catch {} bump(); };
export const setTheme = n => { n === 'emerald' ? H.removeAttribute('data-theme') : H.setAttribute('data-theme', n); try { localStorage.th = n; } catch {} const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = TC[n] || TC.emerald; bump(); };

/* ---------- small components ---------- */
export function Photo({ m, cls = '', onClick }) {
  const s = useS(); const local = s.photos[m.id];
  const [url, setUrl] = useState('');
  useEffect(() => { let on = true; setUrl(''); if (!local && m.photo) photoUrl(m.photo).then(u => on && setUrl(u)).catch(() => {}); return () => { on = false; }; }, [m.photo, local]);
  const src = local || url;
  return <div className={`av ${cls}${src ? ' has' : ''}`} onClick={onClick}>{src ? <img src={src} alt="" decoding="async" /> : initial(m.client_name)}</div>;
}
export const Badge = ({ s }) => <span className={`b ${s}`}>{s === 'due' ? 'Due soon' : s[0].toUpperCase() + s.slice(1)}</span>;
export const Field = ({ label, ...p }) => <label>{label}<input {...p} /></label>;
export const Empty = ({ icon, text, children }) => <div className="c em"><Ic n={icon} /><p>{text}</p>{children}</div>;
export const PayGroup = ({ value = 'cash', onChange }) => <div className="rg">{[['cash', 'Cash'], ['online', 'Online'], ['qr', 'UPI / QR']].map(([v, l]) => <label key={v}><input type="radio" name="pm" value={v} checked={value === v} onChange={() => onChange(v)} /><span>{l}</span></label>)}</div>;
export const ShiftSelect = ({ shifts, ...p }) => <select {...p}><option value="">No shift</option>{shifts.filter(s => s.status === 'active').map(s => <option key={s.id} value={s.id}>{s.shift_name} ({tmx(s.start_time)} - {tmx(s.end_time)})</option>)}</select>;
export const PlanSelect = ({ plans, blank, ...p }) => <select required {...p}>{blank && <option value="">Select plan</option>}{plans.filter(x => x.status === 'active').sort((a, b) => a.duration_days - b.duration_days).map(x => <option key={x.id} value={x.id}>{x.plan_name} — {x.duration_days} days — {inr(x.amount)}</option>)}</select>;
export function useSubmit(fn) {
  const [busy, setBusy] = useState(false);
  return [busy, async e => { e.preventDefault(); if (busy) return; setBusy(true); try { await fn(new FormData(e.target), e.target); } finally { setBusy(false); } }];
}
