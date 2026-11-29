/* Our own form controls, so no screen shows the phone's/browser's default look.
   Select (dropdown), DateField (calendar), TimeField, and ask() = nice confirm popup. */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from './ui.jsx';
import { useOverlay } from './lib/nav.js';

/* ---------------- Select ---------------- */
/* The dropdown list + its full-screen backdrop are drawn on document.body (a portal), so:
   - they can never be clipped / moved by a parent card or a <label>
   - a tap outside only closes the list (the tap never reaches the page behind it)
   Position on desktop comes from the trigger button (CSS variables below). */
const anchorVars = el => {
  const r = el && el.getBoundingClientRect(); if (!r) return {};
  const vh = innerHeight, up = vh - r.bottom < 330 && r.top > vh - r.bottom;
  return { '--dd-x': r.left + 'px', '--dd-w': r.width + 'px', '--dd-y': up ? 'auto' : (r.bottom + 6) + 'px', '--dd-b': up ? (vh - r.top + 6) + 'px' : 'auto' };
};
const Backdrop = ({ onClose }) => <div className="dd-bk" onPointerDown={e => e.preventDefault()} onClick={e => { e.preventDefault(); e.stopPropagation(); onClose(); }} />;

/* options: [{ value, label, sub? }]. Works inside <form>: a hidden input carries `name`. */
export function Select({ value, onChange, options, placeholder = 'Select', name, required, label, icon, disabled, small }) {
  const [open, setOpen] = useState(false), [hi, setHi] = useState(-1), [pos, setPos] = useState({}); const box = useRef(null), trg = useRef(null), lst = useRef(null);
  const cur = options.find(o => String(o.value) === String(value));
  const close = () => setOpen(false);
  const show = () => { setPos(anchorVars(trg.current)); setOpen(true); };
  useOverlay(open, close);
  useEffect(() => { if (open) { setHi(Math.max(0, options.findIndex(o => String(o.value) === String(value)))); document.body.classList.add('nsc'); return () => document.body.classList.remove('nsc'); } }, [open]);
  useEffect(() => { if (!open) return; const f = () => setPos(anchorVars(trg.current)); addEventListener('resize', f); return () => removeEventListener('resize', f); }, [open]);
  useEffect(() => { if (open) (lst.current?.querySelector('.hi') || lst.current?.querySelector('.on'))?.scrollIntoView({ block: 'nearest' }); }, [open, hi]);
  const pick = o => { onChange?.(o.value); close(); };
  const key = e => {
    if (disabled) return;
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); show(); return; }
    if (!open) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(options.length - 1, h + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); options[hi] && pick(options[hi]); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  };
  return <div className={`dd${open ? ' open' : ''}${small ? ' sm' : ''}`} ref={box} onKeyDown={key}>
    {name && <input type="hidden" name={name} value={value ?? ''} />}
    {required && <input className="dd-req" tabIndex={-1} aria-hidden="true" required value={value ?? ''} onChange={() => {}} />}
    <button type="button" className="dd-t" ref={trg} disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => open ? close() : show()}>
      {icon && <Ic n={icon} />}<span className={cur ? '' : 'ph'}>{cur ? cur.label : placeholder}</span><span className="dd-c"><Ic n="chev-d" /></span></button>
    {open && createPortal(<><Backdrop onClose={close} /><div className="dd-l" style={pos} role="listbox"><div className="hdl" />{label && <div className="dd-h">{label}</div>}
      <div className="dd-s" ref={lst}>{options.map((o, i) => { const on = String(o.value) === String(value); return <button type="button" role="option" aria-selected={on} key={String(o.value)} className={`${on ? 'on' : ''}${i === hi ? ' hi' : ''}`} onClick={() => pick(o)} onMouseEnter={() => setHi(i)}>
        <span className="tx">{o.label}{o.sub && <small>{o.sub}</small>}</span><span className="rd">{on && <Ic n="check" />}</span></button>; })}
        {!options.length && <div className="dd-e">Nothing to choose</div>}</div></div></>, document.body)}
  </div>;
}

/* ---------------- Date picker ---------------- */
const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const p2 = n => String(n).padStart(2, '0'), ymd = (y, m, d) => `${y}-${p2(m + 1)}-${p2(d)}`;
const nice = v => { if (!v) return ''; const [y, m, d] = v.split('-').map(Number); return `${p2(d)} ${MN[m - 1].slice(0, 3)} ${y}`; };
export function DateField({ value, onChange, min, max, name, required, label, placeholder = 'Choose date' }) {
  const [open, setOpen] = useState(false), [pos, setPos] = useState({}); const box = useRef(null), trg = useRef(null);
  const base = value ? value.split('-').map(Number) : (() => { const n = new Date(); return [n.getFullYear(), n.getMonth() + 1, n.getDate()]; })();
  const [vy, setVy] = useState(base[0]), [vm, setVm] = useState(base[1] - 1);
  const close = () => setOpen(false); useOverlay(open, close);
  const show = () => { setPos(anchorVars(trg.current)); setOpen(true); };
  useEffect(() => { if (open) { const b = value ? value.split('-').map(Number) : [new Date().getFullYear(), new Date().getMonth() + 1]; setVy(b[0]); setVm(b[1] - 1); document.body.classList.add('nsc'); return () => document.body.classList.remove('nsc'); } }, [open]);
  useEffect(() => { if (!open) return; const f = () => setPos(anchorVars(trg.current)); addEventListener('resize', f); return () => removeEventListener('resize', f); }, [open]);
  const t = new Date(), today = ymd(t.getFullYear(), t.getMonth(), t.getDate());
  const first = new Date(vy, vm, 1).getDay(), dim = new Date(vy, vm + 1, 0).getDate(), cells = [...Array(first).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)];
  const mv = n => { let m = vm + n, y = vy; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } setVm(m); setVy(y); };
  const bad = s => (min && s < min) || (max && s > max);
  const pick = s => { if (bad(s)) return; onChange?.(s); close(); };
  const years = []; for (let y = t.getFullYear() + 3; y >= t.getFullYear() - 12; y--) years.push({ value: y, label: String(y) });
  return <div className={`dd dp${open ? ' open' : ''}`} ref={box}>
    {name && <input type="hidden" name={name} value={value || ''} />}
    {required && <input className="dd-req" tabIndex={-1} aria-hidden="true" required value={value || ''} onChange={() => {}} />}
    <button type="button" className="dd-t" ref={trg} aria-haspopup="dialog" aria-expanded={open} aria-label={label} onClick={() => open ? close() : show()}><Ic n="calendar" /><span className={value ? '' : 'ph'}>{value ? nice(value) : placeholder}</span></button>
    {open && createPortal(<><Backdrop onClose={close} /><div className="dd-l dp-l" style={pos} role="dialog" aria-label="Choose date"><div className="hdl" />
      <div className="dp-h"><button type="button" className="ib" onClick={() => mv(-1)} aria-label="Previous month"><Ic n="chev-l" /></button><b>{MN[vm]} {vy}</b><button type="button" className="ib" onClick={() => mv(1)} aria-label="Next month"><Ic n="chev-r" /></button></div>
      <div className="dp-w">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="dp-g">{cells.map((d, i) => { if (!d) return <i key={i} />; const s = ymd(vy, vm, d); return <button type="button" key={i} disabled={bad(s)} className={`${s === value ? 'on' : ''}${s === today ? ' td' : ''}`} onClick={() => pick(s)}>{d}</button>; })}</div>
      <div className="dp-f">{!required && value ? <button type="button" className="btn o s" onClick={() => { onChange?.(''); close(); }}>Clear</button> : <span />}<button type="button" className="btn s" disabled={bad(today)} onClick={() => pick(today)}><Ic n="calendar-check" />Today</button></div></div></>, document.body)}
  </div>;
}

/* ---------------- Time picker (hour : minute AM/PM) ---------------- */
export function TimeField({ value, onChange, name, label }) {
  const [h24, mi] = (value || '06:00').split(':').map(Number), ap = h24 >= 12 ? 'PM' : 'AM', h12 = h24 % 12 || 12;
  const set = (h, m, a) => { let x = h % 12; if (a === 'PM') x += 12; onChange?.(`${p2(x)}:${p2(m)}`); };
  const mins = [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), mi])].sort((a, b) => a - b);
  return <div className="tf" role="group" aria-label={label}>
    {name && <input type="hidden" name={name} value={value || '06:00'} />}
    <Select small label="Hour" value={h12} onChange={v => set(+v, mi, ap)} options={Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: p2(i + 1) }))} />
    <span className="tc">:</span>
    <Select small label="Minute" value={mi} onChange={v => set(h12, +v, ap)} options={mins.map(m => ({ value: m, label: p2(m) }))} />
    <Select small label="AM / PM" value={ap} onChange={v => set(h12, mi, v)} options={[{ value: 'AM', label: 'AM' }, { value: 'PM', label: 'PM' }]} />
  </div>;
}

/* ---------------- Confirm popup: await ask({...}) -> true / false ---------------- */
let CQ = null; const cs = new Set(); const setC = v => { CQ = v; cs.forEach(f => f()); };
export const ask = o => new Promise(res => setC({ ...o, res }));
export function ConfirmHost() {
  const c = useSyncExternalStore(cb => { cs.add(cb); return () => cs.delete(cb); }, () => CQ);
  const done = v => { if (!c) return; const r = c.res; setC(null); r(v); };
  useOverlay(!!c, () => { if (CQ) { const r = CQ.res; CQ = null; cs.forEach(f => f()); r(false); } });
  useEffect(() => { document.body.classList.toggle('nsc', !!c); }, [c]);
  if (!c) return null;
  return <div className="cfm" role="alertdialog" aria-modal="true" aria-label={c.title}><div className="cfm-bk" onClick={() => done(false)} /><div className="cfm-p">
    <span className={`cfm-i${c.danger ? ' d' : ''}`}><Ic n={c.icon || (c.danger ? 'trash' : 'info')} /></span>
    <h3>{c.title}</h3>{c.text && <p>{c.text}</p>}
    <div className="cfm-a"><button type="button" className="btn o" onClick={() => done(false)}>{c.no || 'Cancel'}</button><button type="button" className={`btn${c.danger ? ' r2' : ''}`} autoFocus onClick={() => done(true)}>{c.yes || 'Yes'}</button></div></div></div>;
}
