import { useMemo, useState } from 'react';
import { Ic, Empty } from '../ui.jsx';
import { ActionBar } from '../components/ActionBar.jsx';
import { useS } from '../lib/store.js';
import { Select, DateField } from '../controls.jsx';
import { inr, fmtDTY, wa, tel, ymd, addDays, initial } from '../lib/util.js';

const MLBL = { cash: 'Cash', online: 'Online', qr: 'UPI / QR' };
const STATUSES = ['paid', 'pending', 'failed', 'refunded'];
const cap = v => (v ? String(v)[0].toUpperCase() + String(v).slice(1) : '—');
const EMPTY = { q: '', method: '', status: '', from: '', to: '', sort: 'newest' };
const csvSafe = v => { v = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };

export default function Payments() {
  const s = useS(); const t = ymd(new Date());
  const [f, setF] = useState(EMPTY); const [lim, setLim] = useState(50);
  const up = (k, v) => { setF(x => ({ ...x, [k]: v })); setLim(50); };
  const reset = () => { setF(EMPTY); setLim(50); };

  /* every payment + its member and plan, with the date (YYYY-MM-DD) worked out once */
  const all = useMemo(() => {
    const mm = new Map(s.members.map(m => [m.id, m])), pl = new Map(s.plans.map(p => [p.id, p]));
    return s.payments.map(p => ({ ...p, m: mm.get(p.member_id), plan: pl.get(p.plan_id), amt: Number(p.amount) || 0, d: p.paid_at ? ymd(new Date(p.paid_at)) : '' }));
  }, [s.payments, s.members, s.plans]);

  const rows = useMemo(() => {
    let [from, to] = [f.from, f.to]; if (from && to && from > to) [from, to] = [to, from];
    const q = f.q.trim().toLowerCase();
    const r = all.filter(p => (!f.method || p.payment_method === f.method) && (!f.status || p.payment_status === f.status)
      && (!from || (p.d && p.d >= from)) && (!to || (p.d && p.d <= to))
      && (!q || [p.m?.client_name, p.m?.phone, p.m?.member_code, p.payment_note, p.receipt, p.plan?.plan_name, p.amt].join(' ').toLowerCase().includes(q)));
    const byDate = (a, b) => String(b.paid_at || '').localeCompare(String(a.paid_at || '')) || String(b.id).localeCompare(String(a.id));
    const o = { newest: byDate, oldest: (a, b) => byDate(b, a), high: (a, b) => b.amt - a.amt || byDate(a, b), low: (a, b) => a.amt - b.amt || byDate(a, b) }[f.sort] || byDate;
    return r.sort(o);
  }, [all, f]);

  const sm = useMemo(() => {
    let col = 0, mon = 0, pd = 0, pn = 0; const ym = t.slice(0, 7);
    rows.forEach(p => { if (p.payment_status === 'paid') { col += p.amt; pd++; if (p.d.slice(0, 7) === ym) mon += p.amt; } else if (p.payment_status === 'pending') pn++; });
    return { col, mon, pd, pn };
  }, [rows, t]);

  const shown = rows.slice(0, lim);
  const lastM = (() => { const d = new Date(); return [ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1)), ymd(new Date(d.getFullYear(), d.getMonth(), 0))]; })();
  const quick = { Today: [t, t], Yesterday: [addDays(t, -1), addDays(t, -1)], 'Last 7 days': [addDays(t, -6), t], 'This month': [t.slice(0, 8) + '01', t], 'Last month': lastM };
  const filtered = !!(f.q || f.method || f.status || f.from || f.to);

  const exportCsv = () => {
    if (!rows.length) return;
    const head = ['Receipt ID', 'Payer name', 'Phone', 'Member code', 'Amount INR', 'Payment method', 'Payment status', 'Plan', 'Paid at', 'Payment note'];
    const lines = [head.map(csvSafe).join(','), ...rows.map(p => [p.receipt || String(p.id).slice(0, 8), p.m?.client_name, p.m?.phone, p.m?.member_code, p.amount, p.payment_method, p.payment_status, p.plan?.plan_name, p.paid_at, p.payment_note].map(csvSafe).join(','))];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = `payment-history-${t}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  return <div className="ph-wrap">
    <div className="ph-stats">
      <div className="c ph-stat"><small>Transactions</small><strong>{rows.length.toLocaleString('en-IN')}</strong><em>{sm.pd} paid · {sm.pn} pending</em></div>
      <div className="c ph-stat"><small>Collected</small><strong>{inr(sm.col)}</strong></div>
      <div className="c ph-stat"><small>This month</small><strong>{inr(sm.mon)}</strong></div></div>

    <div className="c ph-fc">
      <div className="sr"><Ic n="search" /><input type="search" value={f.q} onChange={e => up('q', e.target.value)} placeholder="Search name, phone, member ID, receipt, plan or note" aria-label="Search payments" enterKeyHint="search" /></div>
      <div className="ph-g">
        <Select small label="Payment method" icon="card" value={f.method} onChange={v => up('method', v)} options={[{ value: '', label: 'All methods' }, { value: 'cash', label: 'Cash' }, { value: 'online', label: 'Online' }, { value: 'qr', label: 'UPI / QR' }]} />
        <Select small label="Payment status" icon="check-c" value={f.status} onChange={v => up('status', v)} options={[{ value: '', label: 'All statuses' }, ...STATUSES.map(v => ({ value: v, label: cap(v) }))]} />
        <DateField label="From date" value={f.from} onChange={v => up('from', v)} placeholder="From date" max={f.to || undefined} />
        <DateField label="To date" value={f.to} onChange={v => up('to', v)} placeholder="To date" min={f.from || undefined} />
        <Select small label="Sort by" icon="filter" value={f.sort} onChange={v => up('sort', v)} options={[{ value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }, { value: 'high', label: 'Amount: high to low' }, { value: 'low', label: 'Amount: low to high' }]} />
        <button className="btn o ph-rs" type="button" onClick={reset} disabled={!filtered && f.sort === 'newest'}><Ic n="refresh" />Reset</button></div>
      <div className="ph-quick">{Object.entries(quick).map(([l, [a, b]]) => { const on = f.from === a && f.to === b; return <button type="button" key={l} className={on ? 'on' : ''} onClick={() => { setF(x => ({ ...x, from: on ? '' : a, to: on ? '' : b })); setLim(50); }}>{l}</button>; })}</div></div>

    {shown.length ? <div className="ph-list">{shown.map(r => {
      const name = r.m?.client_name || ''; const ph = String(r.m?.phone || '').replace(/[^\d+]/g, ''); const st = STATUSES.includes(r.payment_status) ? r.payment_status : 'other'; const rc = r.receipt || String(r.id).slice(0, 8);
      return <article className="c ph-card" key={r.id}>
        <div className="ph-card-top"><div className="ph-person"><div className="ph-avatar">{name ? initial(name) : '?'}</div><div style={{ minWidth: 0 }}><div className="ph-name">{name || 'Member record unavailable'}</div><span className="ph-muted">{r.m?.phone || 'Phone not available'}{r.m?.member_code ? ' · ' + r.m.member_code : ''}</span></div></div>
          <div className="ph-rt"><div className="ph-amount">{inr(r.amt)}</div><span className={`ph-pill ${st}`}>{cap(r.payment_status)}</span></div></div>
        <div className="ph-meta"><div><small>Date & time</small><b>{fmtDTY(r.paid_at) || '—'}</b></div><div><small>Paid through</small><b>{MLBL[r.payment_method] || cap(r.payment_method)}</b></div><div><small>Plan</small><b>{r.plan?.plan_name || 'Not linked'}</b></div><div><small>Receipt</small><b>#{rc}</b></div></div>
        {r.payment_note && <div className="ph-note"><strong>Note:</strong> {r.payment_note}</div>}
        {ph && <div className="ph-foot"><div className="ph-actions"><a className="btn o s" href={tel(ph)}><Ic n="phone" />Call</a><a className="btn o s" target="_blank" rel="noopener noreferrer" href={wa(ph, `Hello ${name || 'there'}, regarding your payment receipt #${r.receipt || ''} of ${inr(r.amt)}.`)}><Ic n="chat" />WhatsApp</a></div></div>}</article>;
    })}</div>
      : filtered ? <Empty kind="search" title="No payments found" text="Try changing the search, dates, method or status." /> : <Empty kind="payments" title="No payments yet" text="Payments will be listed here after you add or renew a member." />}

    {rows.length > lim && <div className="ph-more"><button type="button" className="btn o" onClick={() => setLim(lim + 50)}>Show more ({(rows.length - lim).toLocaleString('en-IN')} left)<Ic n="chev-d" /></button></div>}
    <ActionBar fallback="/settings"><button type="button" className="btn" onClick={exportCsv} disabled={!rows.length}><Ic n="download" />Export CSV</button></ActionBar>
  </div>;
}
