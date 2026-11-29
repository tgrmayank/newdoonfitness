import { statusFor, daysLeft, fmtD, inr, lefttxt } from './util.js';
export function enrich(m, s) {
  const plan = s.plans.find(p => p.id === m.current_plan_id), shift = s.shifts.find(x => x.id === m.shift_id);
  const paid = s.payments.filter(p => p.member_id === m.id && p.payment_status === 'paid');
  return { ...m, status: statusFor(m.plan_expiry_date, m.inactive), days: daysLeft(m.plan_expiry_date), plan_name: plan?.plan_name || '', duration_days: plan?.duration_days || 0, shift_name: shift?.shift_name || '',
    pay: paid.length ? { n: paid.length, tot: paid.reduce((a, p) => a + Number(p.amount), 0), last: paid.map(p => p.paid_at).sort().pop() } : null };
}
export function details(m) {
  const exp = m.plan_expiry_date, dn = exp ? m.days : null; let pct = null;
  if (m.plan_start_date && exp) { const tot = Math.max(1, (new Date(exp) - new Date(m.plan_start_date)) / 864e5 + 1), used = (new Date(new Date().toDateString()) - new Date(m.plan_start_date)) / 864e5 + 1; pct = Math.max(0, Math.min(100, Math.round(used / tot * 100))); }
  const x = { dv: dn === null ? '—' : String(Math.abs(dn)), dl: dn === null ? 'No plan' : dn < 0 ? 'days overdue' : dn === 0 ? 'Expires today' : dn === 1 ? 'day left' : 'days left', amt: inr(m.plan_amount), tot: m.pay ? inr(m.pay.tot) : '₹0', tn: m.pay ? m.pay.n + (m.pay.n === 1 ? ' payment' : ' payments') : 'Total paid', pct, start: fmtD(m.plan_start_date), end: fmtD(exp) };
  const sections = [
    ['Contact', 'phone', [['Phone', m.phone], ['Alternate phone', m.alternate_phone || '—'], ['ID number', m.id_number || '—']]],
    ['Membership', 'idcard', [['Member code', m.member_code], ['Status', m.status === 'due' ? 'Due soon' : m.status[0].toUpperCase() + m.status.slice(1)], ['Shift', m.shift_name || 'No shift'], ['Joined', fmtD(String(m.created_at || '').slice(0, 10))]]],
    ['Current plan', 'tag', [['Plan', m.plan_name || '—'], ['Plan duration', m.duration_days ? m.duration_days + ' days' : '—'], ['Plan amount', inr(m.plan_amount)], ['Start date', fmtD(m.plan_start_date)], ['Ends on', fmtD(exp)], ['Time left', lefttxt(m.days, exp)]]],
    ['Payments', 'receipt', [['Total paid', m.pay ? `${inr(m.pay.tot)} (${m.pay.n} payments)` : '₹0'], ['Last payment', m.pay?.last ? fmtD(m.pay.last) : '—']]],
  ];
  return { x, sections };
}
