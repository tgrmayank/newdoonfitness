import { useMemo, useState } from 'react';
import { Ic, Empty } from '../ui.jsx';
import { ActionBar } from '../components/ActionBar.jsx';
import { useS } from '../lib/store.js';
import { Select, DateField } from '../controls.jsx';
import { inr, fmtDTY, wa, tel, ymd, addDays, initial } from '../lib/util.js';

const MLBL = { cash: 'Cash', online: 'Online', qr: 'UPI / QR' };
const csvSafe = v => { v = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };

export default function Payments() {
  const s = useS(); const t = ymd(new Date());
  const [f, setF] = useState({ q: '', method: '', status: '', from: '', to: '', sort: 'newest' }); const [lim, setLim] = useState(50);
  const up = (k, v) => { setF({ ...f, [k]: v }); setLim(50); };
  const all = useMemo(() => { const mm = new Map(s.members.map(m => [m.id, m])), pl = new Map(s.plans.map(p => [p.id, p])); return s.payments.map(p => ({ ...p, m: mm.get(p.member_id), plan: pl.get(p.plan_id) })); }, [s.payments, s.members, s.plans]);
  const rows = useMemo(() => {
    let [from, to] = [f.from, f.to]; if (from && to && from > to) [from, to] = [to, from];
    const q = f.q.trim().toLowerCase();
    const r = all.filter(p => (!f.method || p.payment_method === f.method) && (!f.status || p.payment_status === f.status)
      && (!from || ymd(new Date(p.paid_at)) >= from) && (!to || ymd(new Date(p.paid_at)) <= to)
      && (!q || [p.m?.client_name, p.m?.phone, p.m?.member_code, p.payment_note, p.receipt, p.plan?.plan_name].join(' ').toLowerCase().includes(q)));
    const o = { newest: (a, b) => a.paid_at < b.paid_at ? 1 : -1, oldest: (a, b) => a.paid_at < b.paid_at ? -1 : 1, high: (a, b) => b.amount - a.amount, low: (a, b) => a.amount - b.amount }[f.sort];
    return r.sort(o);
  }, [all, f]);
  const sm = useMemo(() => { const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0); let col = 0, mon = 0, pd = 0, pn = 0; rows.forEach(p => { if (p.payment_status === 'paid') { col += +p.amount; pd++; if (new Date(p.paid_at) >= m0) mon += +p.amount; } else if (p.payment_status === 'pending') pn++; }); return { col, mon, pd, pn }; }, [rows]);
  const shown = rows.slice(0, lim);
  const quick = { Today: [t, t], Yesterday: [addDays(t, -1), addDays(t, -1)], 'Last 7 days': [addDays(t, -6), t], 'This month': [t.slice(0, 8) + '01', t], 'Last month': (() => { const d = new Date(); const a = new Date(d.getFullYear(), d.getMonth() - 1, 1), b = new Date(d.getFullYear(), d.getMonth(), 0); return [ymd(a), ymd(b)]; })() };
  const exportCsv = () => {
    const head = ['Receipt ID', 'Payer name', 'Phone', 'Member code', 'Amount INR', 'Payment method', 'Payment status', 'Plan', 'Paid at', 'Payment note'];
    const lines = [head.map(csvSafe).join(','), ...rows.map(p => [p.receipt || p.id.slice(0, 8), p.m?.client_name, p.m?.phone, p.m?.member_code, p.amount, p.payment_method, p.payment_status, p.plan?.plan_name, p.paid_at, p.payment_note].map(csvSafe).join(','))];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = `payment-history-${t}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  return <div className="ph-wrap">
    <div className="ph-head"><div><h2 style={{ margin: 0 }}>Payment History</h2><p>Complete collection ledger · search, filter, review and export payment records.</p></div></div>
    <div className="ph-stats">
      <div className="c ph-stat"><small>Matching transactions</small><strong>{rows.length.toLocaleString('en-IN')}</strong><em>{sm.pd} paid · {sm.pn} pending</em></div>
      <div className="c ph-stat"><small>Collected in results</small><strong>{inr(sm.col)}</strong><em>Paid transactions only</em></div>
      <div className="c ph-stat"><small>This month · filtered</small><strong>{inr(sm.mon)}</strong><em>Current month paid collection</em></div>
      <div className="c ph-stat"><small>Records on this page</small><strong>{shown.length}</strong><em>{shown.length ? `1–${shown.length}` : 0} shown</em></div></div>
    <div className="c" style={{ margin: 0 }}><div className="ph-filter">
      <label>Search all details<input type="search" value={f.q} onChange={e => up('q', e.target.value)} placeholder="Name, phone, member ID, receipt, plan or note" /></label>
      <label>Payment method<Select label="Payment method" icon="card" value={f.method} onChange={v => up('method', v)} options={[{ value: '', label: 'All methods' }, { value: 'cash', label: 'Cash' }, { value: 'online', label: 'Online' }, { value: 'qr', label: 'UPI / QR' }]} /></label>
      <label>Payment status<Select label="Payment status" icon="check-c" value={f.status} onChange={v => up('status', v)} options={[{ value: '', label: 'All statuses' }, ...['paid', 'pending', 'failed', 'refunded'].map(v => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))]} /></label>
      <label>From date<DateField value={f.from} onChange={v => up('from', v)} placeholder="Any date" max={f.to || undefined} /></label>
      <label>To date<DateField value={f.to} onChange={v => up('to', v)} placeholder="Any date" min={f.from || undefined} /></label>
      <label>Sort by<Select label="Sort by" icon="filter" value={f.sort} onChange={v => up('sort', v)} options={[{ value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }, { value: 'high', label: 'Amount: high to low' }, { value: 'low', label: 'Amount: low to high' }]} /></label>
      <div className="ph-buttons"><button className="btn o" type="button" onClick={() => { setF({ q: '', method: '', status: '', from: '', to: '', sort: 'newest' }); setLim(50); }}><Ic n="refresh" />Reset all</button></div></div>
      <div className="ph-quick">{Object.entries(quick).map(([l, [a, b]]) => <a key={l} href="#/payments" onClick={e => { e.preventDefault(); setF({ ...f, from: a, to: b }); setLim(50); }}>{l}</a>)}</div></div>
    <div className="ph-pager"><span className="cnt">Showing {shown.length ? 1 : 0}–{shown.length} of {rows.length.toLocaleString('en-IN')} matching payment records</span></div>
    {shown.length ? <div className="ph-list">{shown.map(r => { const name = r.m?.client_name || ''; const ph = String(r.m?.phone || '').replace(/[^\d+]/g, ''); const st = ['paid', 'pending', 'failed', 'refunded'].includes(r.payment_status) ? r.payment_status : 'other'; return <article className="c ph-card" key={r.id}>
      <div className="ph-card-top"><div className="ph-person"><div className="ph-avatar">{name ? initial(name) : '?'}</div><div style={{ minWidth: 0 }}><div className="ph-name">{name || 'Member record unavailable'}</div><span className="ph-muted">{r.m?.phone || 'Phone not available'}{r.m?.member_code ? ' · Member ID ' + r.m.member_code : ''}</span></div></div>
        <div><div className="ph-amount">{inr(r.amount)}</div><div className="ph-receipt">Receipt #{r.receipt || r.id.slice(0, 8)}</div></div></div>
      <div className="ph-divider" />
      <div className="ph-meta"><div><small>Payment date & time</small><b>{fmtDTY(r.paid_at)}</b></div><div><small>Paid through</small><b>{MLBL[r.payment_method] || r.payment_method}</b></div><div><small>Membership / plan</small><b>{r.plan?.plan_name || 'Not linked'}</b></div><div><small>Payment status</small><b><span className={`ph-pill ${st}`}>{r.payment_status[0].toUpperCase() + r.payment_status.slice(1)}</span></b></div></div>
      {r.payment_note && <div className="ph-note"><strong>Payment note:</strong> {r.payment_note}</div>}
      <div className="ph-foot"><div className="ph-badges"><span className="ph-pill">{MLBL[r.payment_method]}</span></div>
        <div className="ph-actions">{ph && <a className="btn o s" href={tel(ph)}><Ic n="phone" />Call payer</a>}{ph && <a className="btn o s" target="_blank" rel="noopener noreferrer" href={wa(ph, `Hello ${name || 'there'}, regarding your payment receipt #${r.receipt || ''} of ${inr(r.amount)}.`)}><Ic n="chat" />WhatsApp</a>}</div></div></article>; })}</div>
      : (f.q || f.method || f.status || f.from || f.to) ? <Empty kind="search" title="No payments found" text="Try changing the search, dates, method or status." /> : <Empty kind="payments" title="No payments yet" text="Payments will be listed here after you add or renew a member." />}
    {rows.length > lim && <div className="ph-pager"><span /><button className="btn" onClick={() => setLim(lim + 50)}>Next records <Ic n="chev-d" /></button></div>}
    <ActionBar fallback="/settings"><button type="button" className="btn" onClick={exportCsv}><Ic n="download" />Export CSV</button></ActionBar>
  </div>;
}
