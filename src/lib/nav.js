/* Navigation helper: page history + back button support.
   - go(to)        : open a page (adds to history)
   - replace(to)   : open a page WITHOUT adding to history (use after saving a form)
   - back(fallback): go to the previous page; if there is none, open `fallback`
   - useOverlay    : popups / sheets / dropdowns close with the phone's Back button */
import { useEffect, useRef, useSyncExternalStore } from 'react';

const parse = () => { const h = location.hash.replace(/^#/, '') || '/'; const [p, q = ''] = h.split('?'); return { path: p || '/', q: new URLSearchParams(q), raw: h }; };
let cur = parse(); const rs = new Set();
let stack = [cur.raw], quiet = false;

addEventListener('hashchange', () => {
  cur = parse();
  if (!quiet) { if (stack.length > 1 && stack[stack.length - 2] === cur.raw) stack.pop(); else if (stack[stack.length - 1] !== cur.raw) stack.push(cur.raw); }
  quiet = false; rs.forEach(f => f()); scrollTo(0, 0);
});
export const useRoute = () => useSyncExternalStore(cb => { rs.add(cb); return () => rs.delete(cb); }, () => cur);
export const go = to => { if (ovs.length) return leaveTo(to); location.hash = to; };
export const replace = to => {
  closeAllOverlays(); const raw = to.replace(/^#/, ''); if (raw === cur.raw) return;
  quiet = true; stack[stack.length - 1] = raw; location.replace('#' + raw);
};
export const canBack = () => stack.length > 1;
export const back = (fallback = '/') => { if (canBack()) history.back(); else replace(fallback); };

/* ---------- overlays (sheet, popup, dropdown) and the Back button ---------- */
const ovs = []; let skip = 0;
function closeAllOverlays() { while (ovs.length) { const o = ovs.pop(); try { o.close(); } catch {} } }
export function openOverlay(close) {
  history.pushState({ ov: 1 }, ''); const e = { close }; ovs.push(e);
  return () => {                     /* closed from the screen (not with Back) */
    const i = ovs.indexOf(e); if (i < 0) return;
    ovs.splice(i, 1); skip++; setTimeout(() => { skip = 0; }, 600); history.back();
  };
}
addEventListener('popstate', () => {
  if (skip) { skip--; return; }
  const o = ovs.pop(); if (o) o.close();
});
/* Navigate from inside an overlay (sheet / popup).
   Every open overlay added one history entry. We close them, step back over those entries,
   then open the new page as a normal forward step, so the Back button returns to the page you came from. */
export function leaveTo(to) {
  const n = ovs.length; ovs.splice(0).forEach(o => { try { o.close(); } catch {} });
  if (!n) { if (to !== cur.raw) location.hash = to; return; }
  const after = () => { removeEventListener('popstate', after); if (to !== cur.raw) location.hash = to; };
  addEventListener('popstate', after); history.go(-n);
}
/* page-scroll lock shared by every popup: the page unlocks only when the LAST popup closes */
let LOCKS = 0;
export function lockScroll() {
  LOCKS++; document.body.classList.add('nsc'); let done = false;
  return () => { if (done) return; done = true; if (--LOCKS <= 0) { LOCKS = 0; document.body.classList.remove('nsc'); } };
}
export function useOverlay(open, close) {
  const ref = useRef(close); ref.current = close;
  useEffect(() => { if (!open) return; return openOverlay(() => ref.current()); }, [open]);
}
