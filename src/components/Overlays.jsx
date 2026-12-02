import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Ic, A, Photo, Badge, Empty, go } from '../ui.jsx';
import { useOverlay, leaveTo, lockScroll } from '../lib/nav.js';
import { ActionBar } from './ActionBar.jsx';
import { useD, getS } from '../lib/store.js';
import { enrich, enrichAll, details } from '../lib/derive.js';
import { wa, tel, msgExpiry, inr, fmtD, daysLeft, statusFor, today, diffDays } from '../lib/util.js';

/* tiny event bus: viewMember(id), viewPlans(id), viewPhoto(member) */
let O = { member: null, plans: null, photo: null }; const subs = new Set();
const setO = p => { O = { ...O, ...p }; subs.forEach(f => f()); };
export const viewMember = id => setO({ member: id });
export const viewPlans = id => setO({ plans: id });
export const viewPhoto = (src, name) => src && setO({ photo: { src, name } });
const useO = () => useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => O);

export function Lightbox() {
  const o = useO(); const [z, setZ] = useState(false); const [org, setOrg] = useState('');
  useEffect(() => { setZ(false); }, [o.photo]);
  useEffect(() => (o.photo ? lockScroll() : undefined), [!!o.photo]);
  const close = () => setO({ photo: null }); useOverlay(!!o.photo, close);
  return <div className={`lbx${o.photo ? ' open' : ''}`} role="dialog" aria-label="Member photo" onClick={close}>
    <button type="button" className="lbc" onClick={close} aria-label="Close photo"><Ic n="close" /></button>
    {o.photo && <img alt="" src={o.photo.src} className={z ? 'z' : ''} style={{ transformOrigin: org }} onClick={e => { e.stopPropagation(); if (z) return setZ(false); const r = e.target.getBoundingClientRect(); setOrg(`${(e.clientX - r.left) / r.width * 100}% ${(e.clientY - r.top) / r.height * 100}%`); setZ(true); }} />}
    <div className="lbn">{o.photo?.name}</div><div className="lbh">Tap photo to zoom &middot; tap outside to close</div></div>;
}

export function MemberView() {
  const o = useO(), s = useD(); const raw = o.member && s.members.find(m => m.id === o.member); const m = raw && enrich(raw, s);
  const d = m && details(m); const close = () => setO({ member: null }); useOverlay(!!m, close);
  const lt = to => e => { e.preventDefault(); leaveTo(to); };
  const gym = s.settings.gym_name || 'DOON FITNESS';
  return <div className={`sheet fs${m ? ' open' : ''}`} id="vw" role="dialog" aria-label="Member details"><div className="fp">
    <div className="fh"><b>Member details</b></div>
    {m && <div className={`fb vb s-${m.status}`}>
      <div className="vh"><div className={`vaw${m.photo || s.photos[m.id] ? ' has' : ''}`}><Photo m={m} cls={`big ${m.status}`} onClick={e => { const i = e.currentTarget.querySelector('img'); i && viewPhoto(i.src, m.client_name); }} /><span className="vz"><Ic n="expand" /></span></div>
        <h2>{m.client_name}</h2><div className="vc"><Badge s={m.status} /><span className="vchip">{m.member_code}</span>{m.shift_name && <span className="vchip"><Ic n="sun" />{m.shift_name}</span>}</div></div>
      <div className="vq">
        <a className="qa p" href={tel(m.phone)}><span className="qi"><Ic n="phone" /></span><span className="ql">Call</span></a>
        <a className="qa g" href={wa(m.phone, msgExpiry(m.client_name, gym, m.days, m.plan_expiry_date))} target="_blank" rel="noopener noreferrer"><span className="qi"><Ic n="chat" /></span><span className="ql">WhatsApp</span></a>
        <a className="qa o" href={`#/renew/${m.id}`} onClick={lt(`/renew/${m.id}`)}><span className="qi"><Ic n="refresh" /></span><span className="ql">Renew</span></a>
        <a className="qa" href={`#/edit/${m.id}`} onClick={lt(`/edit/${m.id}`)}><span className="qi"><Ic n="edit" /></span><span className="ql">Edit</span></a>
        <button type="button" className="qa" onClick={() => viewPlans(m.id)}><span className="qi"><Ic n="clock" /></span><span className="ql">Plans</span></button></div>
      <div className="vs"><div className="hi"><b>{d.x.dv}</b><span>{d.x.dl}</span></div><div><b>{d.x.amt}</b><span>Plan amount</span></div><div><b>{d.x.tot}</b><span>{d.x.tn}</span></div></div>
      {d.x.pct != null && <div className="vp"><div className="vl"><b>Membership validity</b><span>{d.x.pct}% used</span></div><div className="vbar"><i style={{ width: d.x.pct + '%' }} /></div><div className="vd2"><span>Start: {d.x.start}</span><span>End: {d.x.end}</span></div></div>}
      <div className="vg">{d.sections.map(([t, ic, rows]) => <section className="vsec" key={t}><div className="vt"><Ic n={ic} />{t}</div>
        {rows.map(([k, v]) => <div key={k} className={`vr${k === 'Status' || k === 'Time left' ? ' hi' : ''}`}><span>{k}</span><b>{(k === 'Phone' || k === 'Alternate phone') && /\d{6,}/.test(v) ? <a href={tel(v)}>{v}</a> : v}</b></div>)}</section>)}</div>
    </div>}<ActionBar inline onBack={close}>{m && <a className="btn" href={`#/renew/${m.id}`} onClick={lt(`/renew/${m.id}`)}><Ic n="refresh" />Renew</a>}</ActionBar></div></div>;
}

export function PlanHistory() {
  const o = useO(), s = useD(); const m = o.plans && s.members.find(x => x.id === o.plans); const close = () => setO({ plans: null }); useOverlay(!!m, close);
  const rows = m ? s.history.filter(h => h.member_id === m.id).sort((a, b) => a.start_date < b.start_date ? 1 : a.start_date > b.start_date ? -1 : 0).map(h => {
    const pay = s.payments.find(p => p.id === h.payment_id), cur = h.status === 'active' && h.expiry_date >= today(), n = diffDays(h.expiry_date, today());
    return { ...h, cur, pay, left: cur ? (n === 0 ? 'Ends today' : n + ' days left') : (n < 0 ? `Ended ${-n} days ago` : 'Replaced by a newer plan') };
  }) : [];
  const row = (k, v) => <div key={k}><span>{k}</span><b>{v}</b></div>;
  return <div className={`sheet fs${m ? ' open' : ''}`} id="pw" role="dialog" aria-label="Plan history"><div className="fp">
    <div className="fh"><b>Plan history</b></div>
    <div className="fb"><h2>{m?.client_name}</h2>
      {!rows.length ? <Empty kind="history" compact title="No plan history yet" text="Plans taken by this member will be listed here." /> : <div className="hl">
        <div className="he sm">{row('Total plans taken', rows.length)}{row('Total amount paid', inr(rows.reduce((a, r) => a + Number(r.amount), 0)))}</div>
        {rows.map((r, i) => <div key={r.id} className={`he${r.cur ? ' cur' : ''}`}><div className="t"><span>Plan {rows.length - i}: {r.plan_name}</span><em>{r.cur ? 'Current' : 'Past'}</em></div>
          {row('Amount', inr(r.amount))}{row('Duration', r.duration_days + ' days')}{row('Start date', fmtD(r.start_date))}{row('End date', fmtD(r.expiry_date))}{row('Status', r.left)}{row('Payment mode', r.pay ? String(r.pay.payment_method || '').toUpperCase() || '-' : '-')}{row('Paid on', r.pay ? fmtD(r.pay.paid_at) : '-')}{r.pay?.payment_note && row('Note', r.pay.payment_note)}</div>)}</div>}
    </div><ActionBar inline onBack={close} /></div></div>;
}

/* popup with expired members, once per login session (Settings > Expired members popup) */
export function ExpiredPopup() {
  const s = useD(); const [open, setOpen] = useState(false);
  const all = enrichAll(s);   /* shared + cached: this popup is always mounted, it must stay cheap */
  const rows = useMemo(() => all.filter(m => m.status === 'expired').sort((a, b) => a.plan_expiry_date < b.plan_expiry_date ? 1 : -1), [all]);
  useEffect(() => { if (s.settings.expired_popup && rows.length && !sessionStorage.dfxp) { sessionStorage.dfxp = 1; setOpen(true); } }, [s.settings.expired_popup, rows.length > 0]);
  useEffect(() => (open ? lockScroll() : undefined), [open]);
  const close = () => setOpen(false); useOverlay(open, close);
  if (!open) return null; const gym = s.settings.gym_name || 'DOON FITNESS';
  return <div className="xpo" role="dialog" aria-modal="true" aria-label="Expired memberships"><div className="xbk" onClick={close} /><div className="xpd">
    <div className="xph"><span className="xpi"><Ic n="bell" /></span><div className="xpt"><b>Expired memberships</b><small>{rows.length} {rows.length === 1 ? 'member has' : 'members have'} not renewed yet</small></div><button type="button" className="ib xpx" aria-label="Close" onClick={close}><Ic n="close" /></button></div>
    <div className="xpl">{rows.slice(0, 60).map(x => <div className="xr" key={x.id}>
      <div className="xrt"><Photo m={x} cls="expired" onClick={e => { const i = e.currentTarget.querySelector('img'); i && viewPhoto(i.src, x.client_name); }} /><div className="mn"><b>{x.client_name}</b><a className="xrp" href={tel(x.phone)}>{x.phone}</a></div><span className="b expired">{-x.days === 1 ? '1 day overdue' : `${-x.days} days overdue`}</span></div>
      <div className="xrg">{[['Plan', x.plan_name || '—'], ['Plan amount', inr(x.plan_amount)], ['Started', fmtD(x.plan_start_date)], ['Expired on', fmtD(x.plan_expiry_date)], ['Shift', x.shift_name || 'No shift'], ['Member code', x.member_code]].map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>
      <div className="xra"><a className="btn o s" href={tel(x.phone)}><Ic n="phone" />Call</a><a className="btn g s" target="_blank" rel="noopener noreferrer" href={wa(x.phone, msgExpiry(x.client_name, gym, x.days, x.plan_expiry_date))}><Ic n="chat" />WhatsApp</a><a className="btn s" href={`#/renew/${x.id}`} onClick={e => { e.preventDefault(); leaveTo(`/renew/${x.id}`); }}><Ic n="refresh" />Renew</a></div></div>)}</div>
    <div className="xpf"><a className="btn o" href="#/due?st=expired" onClick={e => { e.preventDefault(); leaveTo('/due?st=expired'); }}>View all expired ({rows.length})</a><button type="button" className="btn" onClick={close}>Close</button></div></div></div>;
}
