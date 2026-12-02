/* Phone notifications (PWA).
   - notify()       : show one notification (works when the app is installed and allowed)
   - announce()     : compares old and new data and tells what changed (new member, renewal, payment, plan, shift, settings...)
   - checkExpiry()  : once a day tells who expires today / tomorrow / soon / already expired */
import { inr, fmtD, statusFor, daysLeft, today } from './util.js';
import { kvSet } from './idb.js';

const ICON = '/icons/icon-192.png', BADGE = '/icons/badge-96.png';   /* badge = small status-bar icon: must be a white shape on a transparent background */
export const supported = () => typeof Notification !== 'undefined' && 'serviceWorker' in navigator;
export const perm = () => (supported() ? Notification.permission : 'unsupported');
export const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const prefOn = () => localStorage.getItem('df-notify') !== 'off';
export const setPrefOn = on => { localStorage.setItem('df-notify', on ? 'on' : 'off'); kvSet('notifyOn', !!on); };   /* copy for the background sync worker */
export const enabled = () => perm() === 'granted' && prefOn();
export async function requestPerm() {
  if (!supported()) return 'unsupported';
  try { return await Notification.requestPermission(); } catch { return perm(); }
}

export async function notify(title, body, o = {}) {
  if (perm() !== 'granted' || (!o.force && !prefOn())) return false;
  const opt = { body, icon: ICON, badge: BADGE, tag: o.tag, data: { url: o.url || '/' }, vibrate: [120, 60, 120] };
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) { await reg.showNotification(title, opt); return true; }
  } catch {}
  try { new Notification(title, opt); return true; } catch { return false; }
}

/* ---------- what changed? ---------- */
const MF = ['client_name', 'phone', 'alternate_phone', 'id_number', 'shift_id', 'inactive', 'photo', 'current_plan_id', 'plan_start_date', 'plan_expiry_date', 'plan_amount'];
const PF = ['plan_name', 'duration_days', 'amount', 'status'], SF = ['shift_name', 'start_time', 'end_time', 'capacity', 'status'];
const GF = ['gym_name', 'phone', 'email', 'address', 'upi_id', 'auto_renew_date', 'expired_popup'];
const MLBL = { cash: 'Cash', online: 'Online', qr: 'UPI / QR' };
const idx = a => new Map((a || []).map(x => [x.id, x]));
const differs = (a, b, f) => f.some(k => (a[k] ?? null) !== (b[k] ?? null));

export function announce(a, b) {
  if (!enabled()) return;
  const ev = [], mem = idx(b.members), old = idx(a.members), pl = idx(b.plans);
  b.members.forEach(m => {
    const o = old.get(m.id);
    if (!o) ev.push(['New member added', `${m.client_name} · ${m.phone}`, '/members']);
    else if (m.plan_expiry_date !== o.plan_expiry_date || m.current_plan_id !== o.current_plan_id) ev.push(['Membership renewed', `${m.client_name} · ${pl.get(m.current_plan_id)?.plan_name || 'plan'} · active until ${fmtD(m.plan_expiry_date)}`, '/members']);
    else if (!!m.inactive !== !!o.inactive) ev.push([m.inactive ? 'Member made inactive' : 'Member made active', m.client_name, '/members']);
    else if (differs(o, m, MF)) ev.push(['Member details updated', m.client_name, '/members']);
  });
  a.members.forEach(m => { if (!mem.has(m.id)) ev.push(['Member deleted', m.client_name, '/members']); });
  const op = idx(a.payments);
  b.payments.forEach(p => { if (!op.has(p.id) && p.payment_status === 'paid') ev.push(['Payment received ' + inr(p.amount), `${mem.get(p.member_id)?.client_name || 'Member'} · ${MLBL[p.payment_method] || p.payment_method}`, '/payments']); });
  const oplan = idx(a.plans);
  b.plans.forEach(p => { const o = oplan.get(p.id); if (!o) ev.push(['New plan added', `${p.plan_name} · ${p.duration_days} days · ${inr(p.amount)}`, '/plans']); else if (differs(o, p, PF)) ev.push([p.status === 'inactive' ? 'Plan removed' : 'Plan updated', p.plan_name, '/plans']); });
  const bp = idx(b.plans); a.plans.forEach(p => { if (!bp.has(p.id)) ev.push(['Plan removed', p.plan_name, '/plans']); });
  const osh = idx(a.shifts), bsh = idx(b.shifts);
  b.shifts.forEach(x => { const o = osh.get(x.id); if (!o) ev.push(['New shift added', x.shift_name, '/shifts']); else if (differs(o, x, SF)) ev.push(['Shift updated', x.shift_name, '/shifts']); });
  a.shifts.forEach(x => { if (!bsh.has(x.id)) ev.push(['Shift deleted', x.shift_name, '/shifts']); });
  if (a.settings && b.settings && Object.keys(a.settings).length && differs(a.settings, b.settings, GF)) ev.push(['Settings updated', b.settings.gym_name || 'Gym settings', '/settings']);
  if (!ev.length) return;
  const t = Date.now();
  if (ev.length > 5) return void notify(`${ev.length} new updates`, ev.slice(0, 3).map(e => e[0] + ': ' + e[1]).join('\n'), { tag: 'df-multi-' + t, url: '/' });
  ev.forEach((e, i) => notify(e[0], e[1], { tag: `df-${t}-${i}`, url: e[2] }));
}

/* ---------- membership expiry alerts, once a day ---------- */
const names = l => l.slice(0, 3).map(m => m.client_name).join(', ') + (l.length > 3 ? ` +${l.length - 3} more` : '');
export function checkExpiry(s) {
  if (!enabled() || !s.members?.length) return;
  const t = today(); let st = {}; try { st = JSON.parse(localStorage.getItem('df-nx') || '{}'); } catch {}
  if (st.d !== t) st = { d: t, k: [] };
  const send = (k, title, body) => { if (st.k.includes(k)) return; st.k.push(k); notify(title, body, { tag: 'df-' + k, url: '/due' }); };
  const ms = s.members.map(m => ({ ...m, status: statusFor(m.plan_expiry_date, m.inactive), days: daysLeft(m.plan_expiry_date) })).filter(m => m.status !== 'inactive' && m.plan_expiry_date);
  const f = fn => ms.filter(fn), a0 = f(m => m.days === 0), a1 = f(m => m.days === 1), a2 = f(m => m.days >= 2 && m.status === 'due'), ex = f(m => m.status === 'expired');
  if (a0.length) send('x0', `${a0.length} membership${a0.length > 1 ? 's' : ''} expire today`, names(a0));
  if (a1.length) send('x1', `${a1.length} membership${a1.length > 1 ? 's' : ''} expire tomorrow`, names(a1));
  if (a2.length) send('x2', `${a2.length} membership${a2.length > 1 ? 's' : ''} due this week`, names(a2));
  if (ex.length) send('xe', `${ex.length} membership${ex.length > 1 ? 's' : ''} expired`, names(ex) + ' — tap to renew');
  localStorage.setItem('df-nx', JSON.stringify(st));
}
