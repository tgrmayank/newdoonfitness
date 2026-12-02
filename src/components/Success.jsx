import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Ic } from '../ui.jsx';
import { playSuccess } from '../lib/fx.js';
import { inr } from '../lib/util.js';

/* Full-screen green "Payment successful" page.  showSuccess({ title, name, amount, rows:[[label,value]] }) */
let cur = null; const subs = new Set();
const set = v => { cur = v; subs.forEach(f => f()); };
export const showSuccess = o => set({ ...o, id: Date.now() });
const useCur = () => useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => cur);

const COLORS = ['#ffffff', '#fde047', '#86efac', '#bbf7d0', '#facc15', '#4ade80'];
function useCount(to, ms = 1100, delay = 450) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf, t0; const n = Number(to) || 0; if (!n) return setV(0);
    const x = setTimeout(() => { const step = t => { t0 = t0 ?? t; const p = Math.min(1, (t - t0) / ms); setV(Math.round(n * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); }, delay);
    return () => { clearTimeout(x); cancelAnimationFrame(raf); };
  }, [to]);
  return v;
}

function Inner({ o, close }) {
  const amt = useCount(o.amount);
  const bits = useMemo(() => Array.from({ length: 44 }, (_, i) => {
    const a = (i / 44) * Math.PI * 2 + Math.random() * 0.4, r = 120 + Math.random() * 200;
    return { '--x': Math.cos(a) * r + 'px', '--y': Math.sin(a) * r - 40 + 'px', '--rot': Math.round(Math.random() * 720 - 360) + 'deg', '--d': (0.45 + Math.random() * 0.25).toFixed(2) + 's',
      '--c': COLORS[i % COLORS.length], '--w': 6 + Math.round(Math.random() * 6) + 'px', '--h': 8 + Math.round(Math.random() * 10) + 'px', '--r': i % 3 === 0 ? '50%' : '2px' };
  }), []);
  useEffect(() => { playSuccess(); const x = setTimeout(close, 4200); return () => clearTimeout(x); }, []);
  return <div className="sx" role="alertdialog" aria-live="assertive" aria-label={o.title} onClick={close}>
    <i className="sx-glow" /><i className="sx-r r1" /><i className="sx-r r2" /><i className="sx-r r3" />
    <div className="sx-body">
      <div className="sx-badge"><span className="sx-burst">{bits.map((s, i) => <b key={i} style={s} />)}</span>
        <svg viewBox="0 0 120 120" aria-hidden="true"><circle className="sx-c" cx="60" cy="60" r="52" /><path className="sx-t" d="M36 62 L53 78 L85 44" /></svg></div>
      <h1 className="sx-h">{o.title || 'Payment Successful'}</h1>
      {o.amount != null && <div className="sx-amt"><small>&#8377;</small>{amt.toLocaleString('en-IN')}</div>}
      {o.name && <p className="sx-n">{o.name}</p>}
      {o.rows?.length > 0 && <div className="sx-card">{o.rows.filter(r => r[1]).map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>}
      <button type="button" className="sx-btn" onClick={e => { e.stopPropagation(); close(); }}><Ic n="check" />Done</button>
      <small className="sx-tip">Tap anywhere to continue</small>
    </div></div>;
}

export function SuccessHost() {
  const o = useCur(); const ref = useRef(null);
  useEffect(() => { ref.current = o; }, [o]);
  const close = () => { const c = ref.current; if (!c) return; const done = c.onDone; set(null); done && done(); };
  useEffect(() => { if (!o) return; document.body.classList.add('nsc'); return () => document.body.classList.remove('nsc'); }, [!!o]);
  return o ? <Inner key={o.id} o={o} close={close} /> : null;
}
