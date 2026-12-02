import { useEffect, useMemo, useState } from 'react';
import { Ic, Empty, A, Photo } from '../ui.jsx';
import { ActionBar } from '../components/ActionBar.jsx';
import { viewMember } from '../components/Overlays.jsx';
import { useD } from '../lib/store.js';
import { Select, DateField } from '../controls.jsx';
import { inr, fmtD, fmtDT, fmtDTY, wa, tel, ymd, addDays } from '../lib/util.js';

const MLBL = { cash: 'Cash', online: 'Online', qr: 'UPI / QR' };
const STATUSES = ['paid', 'pending', 'failed', 'refunded'];
const cap = v => (v ? String(v)[0].toUpperCase() + String(v).slice(1) : '—');
const EMPTY = { q: '', method: '', status: '', from: '', to: '', sort: 'newest' };
const PAGE = 50;
const MICON = { cash: 'cash', online: 'card', qr: 'qr' }, SICON = { paid: 'check-c', pending: 'clock', failed: 'alert', refunded: 'refresh' };
const KEEP = { f: EMPTY, lim: PAGE, y: 0 };   /* filters and scroll place survive opening a payment and coming back */
/* CSV: stop spreadsheet formulas (=, +, -, @) in text cells; numbers are written as they are */
const csvSafe = v => { if (typeof v === 'number') return String(v); v = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };

export default function Payments() {
  const s = useD(); const t = ymd(new Date());
  const [f, setF] = useState(KEEP.f); const [lim, setLim] = useState(KEEP.lim); const [open, setOpen] = useState(false);
  KEEP.f = f; KEEP.lim = lim;
  useEffect(() => { const y = KEEP.y; if (!y) return; const x = setTimeout(() => scrollTo(0, y), 60); return () => clearTimeout(x); }, []);
  const up = (k, v) => { setF(x => ({ ...x, [k]: v })); setLim(PAGE); };
  const reset = () => { setF(EMPTY); setLim(PAGE); };

  /* every payment + its member and plan, with the date (YYYY-MM-DD) worked out once */
  const all = useMemo(() => {
    const mm = new Map(s.members.map(m => [m.id, m])), pl = new Map(s.plans.map(p => [p.id, p]));
    return s.payments.map(p => {
      const dt = p.paid_at ? new Date(p.paid_at) : null;
      return { ...p, m: mm.get(p.member_id), plan: pl.get(p.plan_id), amt: Number(p.amount) || 0, d: dt && !isNaN(dt) ? ymd(dt) : '' };
    });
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

  /* collected = what is listed below (only paid ones); this month = always the whole month, filters do not change it */
  const col = useMemo(() => rows.reduce((n, p) => n + (p.payment_status === 'paid' ? p.amt : 0), 0), [rows]);
  const mon = useMemo(() => { const ym = t.slice(0, 7); return all.reduce((n, p) => n + (p.payment_status === 'paid' && p.d.slice(0, 7) === ym ? p.amt : 0), 0); }, [all, t]);

  const shown = rows.slice(0, lim);
  const lastM = (() => { const d = new Date(); return [ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1)), ymd(new Date(d.getFullYear(), d.getMonth(), 0))]; })();
  const quick = { Today: [t, t], Yesterday: [addDays(t, -1), addDays(t, -1)], 'Last 7 days': [addDays(t, -6), t], 'This month': [t.slice(0, 8) + '01', t], 'Last month': lastM };
  const nf = [f.method, f.status, f.from, f.to].filter(Boolean).length + (f.sort !== 'newest' ? 1 : 0);
  const filtered = !!(f.q.trim() || f.method || f.status || f.from || f.to);

  const exportCsv = () => {
    if (!rows.length) return;
    const head = ['Receipt ID', 'Payer name', 'Phone', 'Member code', 'Amount INR', 'Payment method', 'Payment status', 'Plan', 'Paid at', 'Payment note'];
    const lines = [head.map(csvSafe).join(','), ...rows.map(p => [p.receipt || String(p.id).slice(0, 8), p.m?.client_name, p.m?.phone, p.m?.member_code, p.amt, p.payment_method, p.payment_status, p.plan?.plan_name, p.paid_at, p.payment_note].map(csvSafe).join(','))];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = `payment-history-${t}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  return <div className="ph">
    <div className="ph-bar">
      <div className="sr"><Ic n="search" /><input type="search" value={f.q} onChange={e => up('q', e.target.value)} placeholder="Search name, phone, receipt, plan" aria-label="Search payments" enterKeyHint="search" /></div>
      <button type="button" className={`btn o ph-fb${nf ? ' on' : ''}`} aria-expanded={open} onClick={() => setOpen(o => !o)}><Ic n="filter" />Filters{nf > 0 && <b>{nf}</b>}</button></div>

    <div className="ph-quick" data-noswipe>{Object.entries(quick).map(([l, [a, b]]) => { const on = f.from === a && f.to === b; return <button type="button" key={l} className={on ? 'on' : ''} onClick={() => { setF(x => ({ ...x, from: on ? '' : a, to: on ? '' : b })); setLim(PAGE); }}>{l}</button>; })}</div>

    {open && <div className="ph-panel">
      <Select small label="Payment method" icon="card" value={f.method} onChange={v => up('method', v)} options={[{ value: '', label: 'All methods' }, { value: 'cash', label: 'Cash' }, { value: 'online', label: 'Online' }, { value: 'qr', label: 'UPI / QR' }]} />
      <Select small label="Payment status" icon="check-c" value={f.status} onChange={v => up('status', v)} options={[{ value: '', label: 'All statuses' }, ...STATUSES.map(v => ({ value: v, label: cap(v) }))]} />
      <DateField label="From date" value={f.from} onChange={v => up('from', v)} placeholder="From date" max={f.to || undefined} />
      <DateField label="To date" value={f.to} onChange={v => up('to', v)} placeholder="To date" min={f.from || undefined} />
      <Select small label="Sort by" icon="filter" value={f.sort} onChange={v => up('sort', v)} options={[{ value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }, { value: 'high', label: 'Highest amount' }, { value: 'low', label: 'Lowest amount' }]} />
      <button className="btn o" type="button" onClick={reset} disabled={!filtered && f.sort === 'newest'}><Ic n="refresh" />Reset</button></div>}

    <div className="ph-sum"><span><b>{rows.length.toLocaleString('en-IN')}</b> payment{rows.length === 1 ? '' : 's'} · <b>{inr(col)}</b> collected</span><span>This month <b>{inr(mon)}</b></span></div>

    {shown.length ? <div className="c ph-list">{shown.map(r => {
      const st = STATUSES.includes(r.payment_status) ? r.payment_status : 'other', mk = MICON[r.payment_method] ? r.payment_method : 'other';
      return <A to={`/payment/${r.id}`} className="pq" key={r.id} onClick={() => { KEEP.y = scrollY; }} aria-label={`${r.m?.client_name || 'Payment'} ${inr(r.amt)}`}>
        <span className={`pq-i ${mk}`}><Ic n={MICON[mk] || 'receipt'} /></span>
        <span className="pq-m"><b>{r.m?.client_name || 'Member removed'}</b><small>{fmtDT(r.paid_at) || '—'}{r.plan?.plan_name ? ' · ' + r.plan.plan_name : ''}</small></span>
        <span className="pq-r"><b className={st === 'paid' ? '' : st}>{inr(r.amt)}</b>{st !== 'paid' && <span className={`ph-pill ${st}`}>{cap(r.payment_status)}</span>}</span>
        <Ic n="chev-r" />
      </A>;
    })}</div>
      : filtered ? <Empty kind="search" title="No payments found" text="Try changing the search, dates, method or status." /> : <Empty kind="payments" title="No payments yet" text="Payments will be listed here after you add or renew a member." />}

    {rows.length > lim && <div className="ph-more"><button type="button" className="btn o" onClick={() => setLim(lim + PAGE)}>Show more ({(rows.length - lim).toLocaleString('en-IN')} left)<Ic n="chev-d" /></button></div>}
    <ActionBar fallback="/"><button type="button" className="btn" onClick={exportCsv} disabled={!rows.length}><Ic n="download" />Export CSV</button></ActionBar>
  </div>;
}


/* ---------------- one payment, full page ---------------- */
const Row = ({ icon, label, children }) => <div className="pd-r"><span className="pd-i"><Ic n={icon} /></span><span className="pd-t"><small>{label}</small><b>{children}</b></span></div>;
export function PaymentDetail({ id }) {
  const s = useD();
  const p = useMemo(() => s.payments.find(x => x.id === id), [s.payments, id]);
  if (!p) return <><Empty kind="payments" title="Payment not found" text="It may have been removed or is still syncing."><A className="btn" to="/payments">Back to payments</A></Empty></>;
  const m = s.members.find(x => x.id === p.member_id), plan = s.plans.find(x => x.id === p.plan_id), h = s.history.find(x => x.payment_id === p.id);
  const st = STATUSES.includes(p.payment_status) ? p.payment_status : 'other', mk = MICON[p.payment_method] ? p.payment_method : 'other', amt = Number(p.amount) || 0;
  const rc = p.receipt || String(p.id).slice(0, 8), gym = s.settings.gym_name || 'DOON FITNESS', ph = String(m?.phone || '').replace(/[^\d+]/g, '');
  const msg = `Hello ${m?.client_name || 'there'}, thank you! We received ${inr(amt)} (${MLBL[p.payment_method] || cap(p.payment_method)}) on ${fmtD(p.paid_at)}${plan?.plan_name ? ' for ' + plan.plan_name : ''}. Receipt #${rc} - ${gym}`;
  return <div className="pd">
    <div className={`pd-hero ${st}`}>
      <span className={`pq-i big ${mk}`}><Ic n={MICON[mk] || 'receipt'} /></span>
      <div className="pd-amt">{inr(amt)}</div>
      <span className={`ph-pill big ${st}`}><Ic n={SICON[st] || 'info'} />{cap(p.payment_status)}</span>
      <small>Receipt #{rc}</small>
    </div>
    <div className="c pd-card">
      <Row icon="calendar" label="Paid on">{fmtDTY(p.paid_at) || '—'}</Row>
      <Row icon={MICON[mk] || 'card'} label="Payment method">{MLBL[p.payment_method] || cap(p.payment_method)}</Row>
      <Row icon="tag" label="Plan">{plan ? `${plan.plan_name} · ${plan.duration_days} days` : '—'}</Row>
      {h && <Row icon="history" label="Membership period">{fmtD(h.start_date)} → {fmtD(h.expiry_date)}</Row>}
      <Row icon="receipt" label="Receipt number">{rc}</Row>
      {p.payment_note && <Row icon="info" label="Note">{p.payment_note}</Row>}
    </div>
    {m ? <div className="c pd-card">
      <div className="pd-m"><Photo m={m} /><span className="pd-t"><b>{m.client_name}</b><small>{[m.phone, m.member_code].filter(Boolean).join(' · ')}</small></span></div>
      <div className="pd-b">
        {ph && <a className="btn o" href={tel(ph)}><Ic n="phone" />Call</a>}
        {ph && <a className="btn o" target="_blank" rel="noopener noreferrer" href={wa(ph, msg)}><Ic n="chat" />WhatsApp</a>}
        <button type="button" className="btn o" onClick={() => viewMember(m.id)}><Ic n="user" />Member</button>
      </div></div>
      : <div className="c pd-card mu">This member has been removed.</div>}
    <ActionBar fallback="/payments" />
  </div>;
}
