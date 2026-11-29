/* Swipe left / right to move between the main pages (like other mobile apps).
   Order: Dashboard > Members > Due > Shifts > Plans > Payments > Password > Settings.
   Not used on form pages (Add / Renew / Edit), so nothing typed is ever lost. */
import { useEffect } from 'react';
import { go } from './nav.js';

const ORDER = ['dashboard', 'members', 'due', 'shifts', 'plans', 'payments', 'password', 'settings'];
const PATH = { dashboard: '/', members: '/members', due: '/due', shifts: '/shifts', plans: '/plans', payments: '/payments', password: '/password', settings: '/settings' };
const FIELD = 'input,textarea,select,[contenteditable="true"],[role="listbox"],[role="slider"],.dd,.dp,.tf';

/* true when the touch started on something that scrolls sideways or is a form field */
function blocked(el) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (n.matches?.(FIELD)) return true;
    if (n.scrollWidth > n.clientWidth + 2) { const o = getComputedStyle(n).overflowX; if (o === 'auto' || o === 'scroll') return true; }
  }
  return false;
}
const overlayOpen = () => document.body.classList.contains('nsc') || !!document.querySelector('.sheet.open,.cfm,.xpo,.lbx.open');

export function useSwipeNav(active) {
  useEffect(() => {
    const i = ORDER.indexOf(active); if (i < 0) return;
    let x0 = 0, y0 = 0, t0 = 0, on = false;
    const start = e => {
      on = false;
      if (e.touches.length !== 1 || overlayOpen()) return;
      const t = e.touches[0];
      if (t.clientX < 24 || t.clientX > innerWidth - 24) return;      /* phone's own edge-back gesture */
      if (blocked(e.target)) return;
      x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); on = true;
    };
    const end = e => {
      if (!on) return; on = false;
      const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      if (Date.now() - t0 > 700 || Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.55) return;
      if (String(getSelection() || '')) return;
      if (overlayOpen()) return;
      const next = ORDER[i + (dx < 0 ? 1 : -1)]; if (!next) return;
      const m = document.querySelector('main'); if (m) { m.dataset.sw = dx < 0 ? 'l' : 'r'; setTimeout(() => { delete m.dataset.sw; }, 320); }
      go(PATH[next]);
    };
    const cancel = () => { on = false; };
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchend', end, { passive: true });
    document.addEventListener('touchcancel', cancel, { passive: true });
    return () => { document.removeEventListener('touchstart', start); document.removeEventListener('touchend', end); document.removeEventListener('touchcancel', cancel); };
  }, [active]);
}
