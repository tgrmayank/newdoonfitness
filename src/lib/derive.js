import { statusFor, daysLeft, fmtD, inr, lefttxt, diffDays, today } from './util.js';
/* Lookups are built once per data array (arrays are replaced, never edited, when data changes),
   so enriching 1000 members no longer scans every payment 1000 times. */
const idC = new WeakMap(), payC = new WeakMap();
const byId = arr => { let m = idC.get(arr); if (!m) { m = new Map(); for (const x of arr) m.set(x.id, x); idC.set(arr, m); } return m; };
const payAgg = arr => {
  let m = payC.get(arr);
  if (!m) {
    m = new Map();
    for (const p of arr) {
      if (p.payment_status !== 'paid') continue;
      let a = m.get(p.member_id); if (!a) { a = { n: 0, tot: 0, last: '' }; m.set(p.member_id, a); }
      a.n++; a.tot += Number(p.amount); if (p.paid_at && p.paid_at > a.last) a.last = p.paid_at;
    }
    payC.set(arr, m);
  }
  return m;
};
export function enrich(m, s) {
  const plan = byId(s.plans).get(m.current_plan_id), shift = byId(s.shifts).get(m.shift_id), a = payAgg(s.payments).get(m.id);
  return { ...m, status: statusFor(m.plan_expiry_date, m.inactive), days: daysLeft(m.plan_expiry_date), plan_name: plan?.plan_name || '', duration_days: plan?.duration_days || 0, shift_name: shift?.shift_name || '',
    pay: a ? { n: a.n, tot: a.tot, last: a.last || undefined } : null };
}
/* every member enriched, shared by all screens and cached until the data (or the day) changes: stable objects also let list rows skip re-rendering */
let EC = null;
export function enrichAll(s) {
  const d = today();
  if (EC && EC.m === s.members && EC.p === s.payments && EC.pl === s.plans && EC.sh === s.shifts && EC.d === d) return EC.r;
  const r = s.members.map(m => enrich(m, s)); EC = { m: s.members, p: s.payments, pl: s.plans, sh: s.shifts, d, r }; return r;
}
export function details(m) {
  const exp = m.plan_expiry_date, dn = exp ? m.days : null; let pct = null;
  if (m.plan_start_date && exp) { const tot = Math.max(1, diffDays(exp, m.plan_start_date) + 1), used = diffDays(today(), m.plan_start_date) + 1; pct = Math.max(0, Math.min(100, Math.round(used / tot * 100))); }
  const x = { dv: dn === null ? '—' : String(Math.abs(dn)), dl: dn === null ? 'No plan' : dn < 0 ? 'days overdue' : dn === 0 ? 'Expires today' : dn === 1 ? 'day left' : 'days left', amt: inr(m.plan_amount), tot: m.pay ? inr(m.pay.tot) : '₹0', tn: m.pay ? m.pay.n + (m.pay.n === 1 ? ' payment' : ' payments') : 'Total paid', pct, start: fmtD(m.plan_start_date), end: fmtD(exp) };
  const sections = [
    ['Contact', 'phone', [['Phone', m.phone], ['Alternate phone', m.alternate_phone || '—'], ['ID number', m.id_number || '—']]],
    ['Membership', 'idcard', [['Member code', m.member_code], ['Status', m.status === 'due' ? 'Due soon' : m.status[0].toUpperCase() + m.status.slice(1)], ['Shift', m.shift_name || 'No shift'], ['Joined', fmtD(String(m.created_at || '').slice(0, 10))]]],
    ['Current plan', 'tag', [['Plan', m.plan_name || '—'], ['Plan duration', m.duration_days ? m.duration_days + ' days' : '—'], ['Plan amount', inr(m.plan_amount)], ['Start date', fmtD(m.plan_start_date)], ['Ends on', fmtD(exp)], ['Time left', lefttxt(m.days, exp)]]],
    ['Payments', 'receipt', [['Total paid', m.pay ? `${inr(m.pay.tot)} (${m.pay.n} payments)` : '₹0'], ['Last payment', m.pay?.last ? fmtD(m.pay.last) : '—']]],
  ];
  return { x, sections };
}
