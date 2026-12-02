import { useMemo, useState, useDeferredValue, memo } from 'react';
import { Ic, A, Photo, Badge, Empty, go } from '../ui.jsx';
import { useD } from '../lib/store.js';
import { enrichAll } from '../lib/derive.js';
import { Select } from '../controls.jsx';
import { viewMember, viewPlans, viewPhoto } from '../components/Overlays.jsx';

/* one list row; skips re-rendering unless this member's own data changes */
const MemberCard = memo(function MemberCard({ m, p }) {
  return <article className={`c mc ${m.status}`}><div className="top">
    <Photo m={m} cls={m.status} onClick={e => { const i = e.currentTarget.querySelector('img'); i ? viewPhoto(i.src, m.client_name) : viewMember(m.id); }} />
    <div className="mn"><b>{m.client_name}</b><span className="ln"><Ic n="sun" />{m.shift_name || 'No shift'}</span><span className="ln"><Ic n="tag" />{m.plan_name || 'No plan'}</span></div><Badge s={m.status} /></div>
    <div className="ac3"><button type="button" className="btn o s" onClick={() => viewPlans(m.id)}><Ic n="clock" />Plans</button>
      {p === 'due' ? <A className="btn g s" to={`/renew/${m.id}`}><Ic n="refresh" />Renew</A> : <A className="btn o s" to={`/edit/${m.id}`}><Ic n="edit" />Edit</A>}
      <button type="button" className="btn s" onClick={() => viewMember(m.id)}><Ic n="user" />View</button></div></article>;
});

export default function Members({ p, q }) {
  const s = useD(); const st = q.get('st') || '', [qs, setQs] = useState(''), [sh, setSh] = useState(q.get('sh') || ''), [lim, setLim] = useState(40);
  const dq = useDeferredValue(qs.trim().toLowerCase());
  const all = enrichAll(s);
  const cn = useMemo(() => { const o = {}; all.forEach(m => { o[m.status] = (o[m.status] || 0) + 1; }); return o; }, [all]);
  const stv = p === 'due' ? (['due', 'expired'].includes(st) ? st : '') : (['active', 'due', 'expired', 'inactive'].includes(st) ? st : '');
  const rows = useMemo(() => {
    let r = all.filter(m => p === 'due' ? (stv ? m.status === stv : m.status === 'due' || m.status === 'expired') : (!stv || m.status === stv));
    if (sh === 'none') r = r.filter(m => !m.shift_id); else if (sh) r = r.filter(m => m.shift_id === sh);
    if (dq) r = r.filter(m => [m.client_name, m.phone, m.member_code, m.id_number].join(' ').toLowerCase().includes(dq));
    return r.sort(p === 'due' ? (a, b) => (a.plan_expiry_date || '') < (b.plan_expiry_date || '') ? -1 : 1 : (a, b) => a.client_name.localeCompare(b.client_name));
  }, [all, p, stv, sh, dq]);
  const tabs = p === 'due' ? [['', 'All', (cn.due || 0) + (cn.expired || 0)], ['due', 'Due soon', cn.due || 0], ['expired', 'Expired', cn.expired || 0]]
    : [['', 'All', all.length], ['active', 'Active', cn.active || 0], ['due', 'Due soon', cn.due || 0], ['expired', 'Expired', cn.expired || 0], ['inactive', 'Inactive', cn.inactive || 0]];
  const shown = rows.slice(0, lim);
  return <>
    <div className="flt"><div className="sr"><Ic n="search" /><input type="search" value={qs} onChange={e => setQs(e.target.value)} placeholder="Search name, phone or code" aria-label="Search members" enterKeyHint="search" /></div>
      <Select small label="Filter by shift" icon="sun" value={sh} onChange={setSh} options={[{ value: '', label: 'All shifts' }, { value: 'none', label: 'No shift' }, ...s.shifts.filter(x => x.status === 'active').map(x => ({ value: x.id, label: x.shift_name }))]} /></div>
    <div className="pl">{tabs.map(([k, l, n]) => <A key={k} to={`/${p}${k ? '?st=' + k : ''}`} className={stv === k ? 'on' : ''}>{l}<em>{n}</em></A>)}</div>
    <div className="cnt">{shown.length} {shown.length === 1 ? 'member' : 'members'}{rows.length > lim ? ' shown' : ''}</div>
    {shown.length ? <div className="lst">{shown.map(m => <MemberCard key={m.id} m={m} p={p} />)}</div>
      : (qs || stv || sh) ? <Empty kind="search" title="No members found" text="Try a different name, phone number or filter." />
      : p === 'due' ? <Empty kind="clear" title="Everyone is on track" text="No memberships are due or expired right now. They will appear here as soon as any are." />
      : <Empty kind="members" title="No members yet" text="Add your first member. Plans, payments and renewals are tracked here."><A className="btn" to="/add-member"><Ic n="plus" />Add member</A></Empty>}
    {rows.length > lim && <div style={{ textAlign: 'center', margin: '18px 0' }}><button className="btn o" onClick={() => setLim(lim + 40)}>Show more members</button></div>}
  </>;
}
