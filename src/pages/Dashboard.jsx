import { useMemo } from 'react';
import { Ic, A, Photo, Badge, Empty } from '../ui.jsx';
import { useD } from '../lib/store.js';
import { enrichAll } from '../lib/derive.js';
import { inr, tm, fmtD, fmtDT, lefttxt, wa, msgExpiry, ymd } from '../lib/util.js';

export default function Dashboard() {
  const s = useD(); const gym = s.settings.gym_name || 'DOON FITNESS';
  const D = useMemo(() => {
    const ms = enrichAll(s), now = new Date(), m0 = new Date(now.getFullYear(), now.getMonth(), 1), p0 = new Date(now.getFullYear(), now.getMonth() - 1, 1), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const c = { t: ms.length, a: 0, d: 0, x: 0, j: 0 }; ms.forEach(m => { if (m.status === 'active') c.a++; else if (m.status === 'due') c.d++; else if (m.status === 'expired') c.x++; if (new Date(m.created_at) >= m0) c.j++; });
    const rv = { tot: 0, mon: 0, prev: 0, today: 0 };
    s.payments.forEach(p => { if (p.payment_status !== 'paid') return; const a = Number(p.amount), t = new Date(p.paid_at); rv.tot += a; if (t >= m0) rv.mon += a; else if (t >= p0) rv.prev += a; if (t >= t0) rv.today += a; });
    const ss = s.shifts.filter(x => x.status === 'active').sort((a, b) => a.start_time < b.start_time ? -1 : 1).map(x => ({ ...x, n: ms.filter(m => m.shift_id === x.id && m.status !== 'inactive').length }));
    const at = ms.filter(m => m.status === 'due' || m.status === 'expired').sort((a, b) => Math.abs(a.days) - Math.abs(b.days) || (a.plan_expiry_date < b.plan_expiry_date ? -1 : 1)).slice(0, 6);
    const rm = [...ms].sort((a, b) => a.created_at < b.created_at ? 1 : -1).slice(0, 5);
    const rp = [...s.payments].sort((a, b) => a.paid_at < b.paid_at ? 1 : -1).slice(0, 6).map(p => ({ ...p, m: s.members.find(x => x.id === p.member_id) })).filter(p => p.m);
    return { c, rv, ss, at, rm, rp };
  }, [s.members, s.payments, s.shifts, s.plans]);  /* eslint-disable-line */
  const { c, rv, ss, at, rm, rp } = D, tot = Math.max(1, c.t), pa = +(c.a / tot * 100).toFixed(1), pd = +(c.d / tot * 100).toFixed(1), px = +(c.x / tot * 100).toFixed(1);
  const chg = rv.prev > 0 ? Math.round((rv.mon - rv.prev) / rv.prev * 100) : null;
  const hr = new Date().getHours(), hello = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening', first = (s.profile.full_name || s.profile.username || '').split(' ')[0];
  const ring = c.t > 0 ? `conic-gradient(#5fe0a8 0 ${pa}%,#f3b857 ${pa}% ${pa + pd}%,#ff8a80 ${pa + pd}% 100%)` : 'conic-gradient(rgba(255,255,255,.22) 0 100%)';
  return <>
    <div className="d-top"><div><h2>{hello}{first ? ', ' + first : ''} 👋</h2><p className="mu">Here is how {gym} is doing today.</p></div><A className="btn only-m" to="/add-member"><Ic n="userplus" />Add member</A></div>
    <section className="sp" aria-label="Collections and members">
      <div className="sp-rev">
        <div className="sp-h"><span>Collected this month</span><b>{new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</b></div>
        <div className="sp-fig"><span>₹</span>{Number(rv.mon).toLocaleString('en-IN')}</div>
        <p className={`sp-dl${chg === null ? '' : chg >= 0 ? ' up' : ' dn'}`}>{chg === null ? 'First month of collections, nothing to compare yet' : <><Ic n="trend" />{chg >= 0 ? '+' : ''}{chg}% from last month</>}</p>
        <div className="sp-lg"><div><span>Today</span><b>{inr(rv.today)}</b></div><div><span>New members</span><b>{c.j}</b></div><div><span>All-time</span><b>{inr(rv.tot)}</b></div></div>
      </div>
      <div className="sp-mem">
        <div className="sp-h"><span>Members</span><b className="sp-n">{c.t}</b></div>
        <div className={`sp-seg${c.t ? '' : ' e'}`} role="img" aria-label={`Active ${c.a}, due soon ${c.d}, expired ${c.x}`}>{c.t ? [[c.a, 'var(--ok)'], [c.d, 'var(--wa)'], [c.x, 'var(--er)']].filter(x => x[0] > 0).map(([n, col], k) => <i key={k} style={{ flex: n, background: col }} />) : <><i /><i /><i /></>}</div>
        <ul className="sp-rows">{[['Active', c.a, 'var(--ok)', '/members?st=active'], ['Due soon', c.d, 'var(--wa)', '/due?st=due'], ['Expired', c.x, 'var(--er)', '/due?st=expired']].map(([l, n, col, to]) => <li key={l}><A to={to}><s style={{ background: col }} />{l}<b>{n}</b><Ic n="chev-r" /></A></li>)}</ul>
      </div>
    </section>
    <div className="d-kp">
      <A className="d-k t" to="/members"><span className="ki"><Ic n="users" /></span><b>{c.t}</b><span>All members</span></A>
      <A className="d-k a" to="/members?st=active"><span className="ki"><Ic n="check" /></span><b>{c.a}</b><span>Active</span><em>{Math.round(pa)}%</em></A>
      <A className="d-k d" to="/due?st=due"><span className="ki"><Ic n="clock" /></span><b>{c.d}</b><span>Due soon</span><em>{Math.round(pd)}%</em></A>
      <A className="d-k x" to="/due?st=expired"><span className="ki"><Ic n="alert" /></span><b>{c.x}</b><span>Expired</span><em>{Math.round(px)}%</em></A></div>
    <div className="d-qa"><A to="/add-member"><span><Ic n="userplus" /></span>Add member</A><A to="/due"><span><Ic n="refresh" /></span>Renewals</A><A to="/payments"><span><Ic n="receipt" /></span>Payments</A><A to="/shifts"><span><Ic n="sun" /></span>Shifts</A></div>
    <div className="d-grid">
      <div><div className="sh2"><span>Needs attention</span><A to="/due">See all</A></div>
        <div className="c d-c">{at.map(m => <div className="rw d-at" key={m.id}><Photo m={m} cls={m.status} /><div className="mn"><b>{m.client_name}</b><span className="mu">{m.phone} · {fmtD(m.plan_expiry_date)}</span></div><span className={`b ${m.status === 'expired' ? 'expired' : 'due'} d-b`}>{lefttxt(m.days, m.plan_expiry_date)}</span>
          <a className="btn g s ic1" target="_blank" rel="noopener noreferrer" href={wa(m.phone, msgExpiry(m.client_name, gym, m.days, m.plan_expiry_date))} aria-label={`WhatsApp ${m.client_name}`}><Ic n="chat" /></a><A className="btn s" to={`/renew/${m.id}`}>Renew</A></div>)}
          {!at.length && <Empty kind="clear" compact title="All memberships are up to date" text="Nobody needs a reminder right now." />}</div></div>
      <div><div className="sh2"><span>Recent payments</span><A to="/payments">History</A></div>
        <div className="c d-c">{rp.map(p => <div className="rw" key={p.id}><Photo m={p.m} /><div className="mn"><b>{p.m.client_name}</b><span className="mu">{String(p.payment_method || '').toUpperCase()} · {fmtDT(p.paid_at)}</span></div><span className="amt d-amt">+{inr(p.amount)}</span></div>)}
          {!rp.length && <Empty kind="payments" compact title="No payments yet" text="Payments show up here after you add or renew a member." />}</div></div></div>
    <div className="sh2"><span>Shift occupancy</span><A to="/shifts">Manage</A></div>
    <div className="two d-sh">{ss.map(x => { const pc = x.capacity > 0 ? Math.min(100, Math.round(x.n / x.capacity * 100)) : 0; return <div key={x.id} className={`c d-s${pc >= 90 ? ' full' : ''}`}><div className="d-sn"><span className="ico"><Ic n="sun" /></span><div><b>{x.shift_name}</b><span className="mu">{tm(x.start_time)} – {tm(x.end_time)}</span></div>{x.capacity > 0 && <em>{pc}%</em>}</div><div className="k">{x.n}<span className="mu">{x.capacity > 0 ? ` / ${x.capacity} seats` : ' members'}</span></div>{x.capacity > 0 && <div className="bar"><i style={{ width: pc + '%' }} /></div>}</div>; })}
      {!ss.length && <Empty kind="shifts" title="No shifts yet" text="Add morning or evening batches to see how full each one is."><A className="btn s" to="/shifts">Add shift</A></Empty>}</div>
    <div className="sh2"><span>Recently joined</span><A to="/members">All members</A></div>
    <div className="c d-c">{rm.map(m => <div className="rw" key={m.id}><Photo m={m} cls={m.status} /><div className="mn"><b>{m.client_name}</b><span className="mu">{m.shift_name || 'No shift'} · {m.phone}</span></div><Badge s={m.status} /></div>)}
      {!rm.length && <Empty kind="members" compact title="No members yet" text="Add your first member to get started."><A className="btn s" to="/add-member">Add first member</A></Empty>}</div>
  </>;
}
