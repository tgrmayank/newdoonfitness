import { useEffect, useState, useSyncExternalStore, memo } from 'react';
import { Select } from './controls.jsx';
import { useRoute, go, replace, back, canBack } from './lib/nav.js';
export { useRoute, go, replace, back, canBack };
import ICONS from './icons.js';
import { photoUrl, photoCached, useSlice } from './lib/store.js';
import { initial, inr, tm as tmx } from './lib/util.js';
import Illus from './components/Illus.jsx';

const ALL = ICONS;
const FILTER = '<filter id="lg" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.011 0.03" numOctaves="2" seed="4" result="n"/><feGaussianBlur in="n" stdDeviation="1.4" result="nb"/><feDisplacementMap in="SourceGraphic" in2="nb" scale="24" xChannelSelector="R" yChannelSelector="G"/></filter>';
const SPRITE = '<defs>' + FILTER + Object.entries(ALL).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join('') + '</defs>';
export const Sprite = memo(() => <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: SPRITE }} />);
export const Ic = ({ n }) => <svg className="i" aria-hidden="true"><use href={`#i-${n}`} /></svg>;

/* ---------- router lives in lib/nav.js ---------- */
export const A = ({ to, children, ...p }) => <a href={'#' + to} {...p}>{children}</a>;
export const BackBtn = ({ to = '/', children, className = 'btn o', ...p }) => <button type="button" className={className} onClick={() => back(to)} {...p}>{children}</button>;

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
export const Photo = memo(function Photo({ m, cls = '', onClick }) {
  const local = useSlice(s => ({ u: s.photos[m.id] })).u;   /* only this photo's own pending upload can re-render it */
  const [url, setUrl] = useState(() => (m.photo && photoCached(m.photo)) || '');
  useEffect(() => {
    let on = true;
    if (local || !m.photo) { setUrl(''); return; }
    const c = photoCached(m.photo); if (c) { setUrl(c); return; }   /* already downloaded: show at once, no flicker */
    setUrl(''); photoUrl(m.photo).then(u => on && setUrl(u)).catch(() => {});
    return () => { on = false; };
  }, [m.photo, local]);
  const src = local || url;
  return <div className={`av ${cls}${src ? ' has' : ''}`} onClick={onClick}>{src ? <img src={src} alt="" decoding="async" loading="lazy" /> : initial(m.client_name)}</div>;
});
export const Badge = ({ s }) => <span className={`b ${s}`}>{s === 'due' ? 'Due soon' : s[0].toUpperCase() + s.slice(1)}</span>;
export const Field = ({ label, ...p }) => <label>{label}<input {...p} /></label>;
const EK = { sun: 'shifts', tag: 'plans', alert: 'search', receipt: 'payments', users: 'members', lock: 'lock' };
/* empty screen: picture + short title + one line of help + optional button. kind: members | clear | search | payments | plans | shifts | lock | history */
export const Empty = ({ kind, icon, title, text, compact, children }) => <div className={`${compact ? '' : 'c '}emx${compact ? ' cp' : ''}`}><Illus kind={kind || EK[icon] || 'search'} /><h3>{title || text}</h3>{title && text && <p>{text}</p>}{children}</div>;
const PAY = [['cash', 'Cash', 'cash'], ['online', 'Online', 'card'], ['qr', 'UPI / QR', 'qr']];
export const PayGroup = ({ value = 'cash', onChange }) => <div className="rg" role="radiogroup" aria-label="Payment method">{PAY.map(([v, l, ic]) => <label key={v}><input type="radio" name="pm" value={v} checked={value === v} onChange={() => onChange(v)} /><span><Ic n={ic} />{l}</span></label>)}</div>;
/* dropdowns: onChange gets the chosen value directly (not an event) */
export function ShiftSelect({ shifts, value, defaultValue = '', onChange, name, label = 'Choose shift', allLabel = 'No shift' }) {
  const [own, setOwn] = useState(defaultValue); const v = value ?? own;
  const opts = [{ value: '', label: allLabel }, ...shifts.filter(s => s.status === 'active').map(s => ({ value: s.id, label: s.shift_name, sub: `${tmx(s.start_time)} - ${tmx(s.end_time)}` }))];
  return <Select name={name} label={label} icon="sun" value={v} onChange={x => { setOwn(x); onChange?.(x); }} options={opts} />;
}
export function PlanSelect({ plans, blank, value, onChange, required = true }) {
  const opts = plans.filter(x => x.status === 'active').sort((a, b) => a.duration_days - b.duration_days).map(x => ({ value: x.id, label: x.plan_name, sub: `${x.duration_days} days · ${inr(x.amount)}` }));
  return <Select label="Choose plan" icon="wallet" required={required} placeholder="Select plan" value={value} onChange={onChange} options={opts} />;
}
export function useSubmit(fn) {
  const [busy, setBusy] = useState(false);
  return [busy, async e => { e.preventDefault(); if (busy) return; setBusy(true); try { await fn(new FormData(e.target), e.target); } finally { setBusy(false); } }];
}
