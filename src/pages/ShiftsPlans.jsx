import { useState } from 'react';
import { Ic, A, Field, Empty } from '../ui.jsx';
import { useS, toast, isOwner, saveShift, deleteShift, savePlan, removePlan } from '../lib/store.js';
import { tm, inr } from '../lib/util.js';
import { TimeField, ask } from '../controls.jsx';
import { ActionBar } from '../components/ActionBar.jsx';

const jump = id => { const el = document.getElementById(id); if (!el) return; if (el.tagName === 'DETAILS') el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => el.querySelector('input')?.focus({ preventScroll: true }), 380); };
const run = async (fn, ok) => { try { await fn(); toast(ok); return true; } catch (x) { toast(x.message, 'err'); return false; } };

function ShiftForm({ sh, onDone, label }) {
  const [st, setSt] = useState(sh ? sh.start_time.slice(0, 5) : '06:00'), [en, setEn] = useState(sh ? sh.end_time.slice(0, 5) : '10:00');
  const submit = async e => { e.preventDefault(); const f = new FormData(e.target); const okk = await run(() => saveShift({ id: sh?.id, name: f.get('name'), start: f.get('start'), end: f.get('end'), cap: f.get('cap') }), sh ? 'Shift updated.' : 'Shift added.'); if (okk && !sh) { e.target.reset(); setSt('06:00'); setEn('10:00'); } };
  return <form className="sv" style={sh ? { marginTop: 12 } : undefined} onSubmit={submit}><div className="fg">
    <Field label="Shift name" name="name" defaultValue={sh?.shift_name || ''} required placeholder="e.g. Afternoon" /><label>Start time<TimeField name="start" value={st} onChange={setSt} label="Start time" /></label><label>End time<TimeField name="end" value={en} onChange={setEn} label="End time" /></label><Field label="Max members (0 = unlimited)" name="cap" type="number" min="0" inputMode="numeric" defaultValue={sh ? sh.capacity : 0} /></div>
    <div className="fa"><button className={`btn${sh ? ' s' : ''}`}>{!sh && <Ic n="plus" />}{label}</button></div></form>;
}
export function Shifts() {
  const s = useS(), own = isOwner();
  const rows = s.shifts.filter(x => x.status === 'active').sort((a, b) => a.start_time < b.start_time ? -1 : 1).map(x => ({ ...x, n: s.members.filter(m => m.shift_id === x.id && !m.inactive).length }));
  return <><div className="lst">{rows.map(x => { const pc = x.capacity > 0 ? Math.min(100, Math.round(x.n / x.capacity * 100)) : 0; return <div className="c" key={x.id}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}><b style={{ fontSize: 17 }}>{x.shift_name}</b><span className="b">{tm(x.start_time)} – {tm(x.end_time)}</span></div>
    <div className="k">{x.n}<span className="mu">{x.capacity > 0 ? ` / ${x.capacity} seats` : ' members · unlimited'}</span></div>{x.capacity > 0 && <div className="bar"><i style={{ width: pc + '%' }} /></div>}
    <div className="dr"><A className="btn s o" to={`/members?sh=${x.id}`}><Ic n="users" />View members</A>{own && <button type="button" className="btn s r" onClick={async () => (await ask({ title: 'Delete this shift?', text: 'Members of this shift will become unassigned.', yes: 'Delete', danger: true })) && run(() => deleteShift(x.id), 'Shift deleted. Its members are now unassigned.')}><Ic n="trash" />Delete</button>}</div>
    {own && <details className="dt"><summary>Edit shift</summary><ShiftForm sh={x} label="Save changes" /></details>}</div>; })}</div>
    {!rows.length && <Empty kind="shifts" title="No shifts yet" text="Add morning, evening or any batch timing to start assigning members." />}
    {own && <><div className="sh2"><span>Add a new shift</span></div><div className="c" id="add-shift"><ShiftForm label="Add shift" /></div></>}
    <ActionBar fallback="/settings">{own && <button type="button" className="btn" onClick={() => jump('add-shift')}><Ic n="plus" />Add shift</button>}</ActionBar></>;
}

function PlanForm({ pl, label }) {
  const submit = async e => { e.preventDefault(); const f = new FormData(e.target); const okk = await run(() => savePlan({ id: pl?.id, name: f.get('name'), days: f.get('days'), amount: f.get('amount') }), pl ? 'Plan updated. Existing members keep their current dates.' : 'Plan added.'); if (okk && !pl) e.target.reset(); };
  return <form className="sv" onSubmit={submit}><div className="fg"><Field label="Plan name" name="name" defaultValue={pl?.plan_name || ''} required placeholder="e.g. Monthly" /><Field label="Duration (days)" name="days" type="number" min="1" required inputMode="numeric" defaultValue={pl?.duration_days || 30} /><Field label="Amount (₹)" name="amount" type="number" min="0" step="0.01" required inputMode="decimal" defaultValue={pl?.amount ?? ''} /></div><div className="fa"><button className={`btn${pl ? ' s' : ''}`}><Ic n={pl ? 'check' : 'plus'} />{label}</button></div></form>;
}
export function Plans() {
  const s = useS(); if (!isOwner()) return <><Empty kind="lock" title="Owner only" text="Only the owner can manage membership plans." /><ActionBar fallback="/settings" /></>;
  const plans = s.plans.filter(p => p.status === 'active').sort((a, b) => a.duration_days - b.duration_days);
  return <><div className="cnt">{plans.length} active {plans.length === 1 ? 'plan' : 'plans'} · tap a plan to edit or remove it</div>
    {plans.map(p => <details className="c ac2" key={p.id}><summary><span className="ico"><Ic n="tag" /></span><span className="tx"><b>{p.plan_name}</b><small>{p.duration_days} days</small></span><span className="amt">{inr(p.amount)}</span><Ic n="chev-d" /></summary>
      <div className="bd"><PlanForm pl={p} label="Save plan" /><div style={{ marginTop: 10 }}><button type="button" className="btn s r" onClick={async () => (await ask({ title: 'Remove this plan?', text: 'Existing members and payments stay safe.', yes: 'Remove', danger: true })) && run(() => removePlan(p.id), 'Plan removed. Existing members and payment history are not affected.')}><Ic n="trash" />Remove plan</button></div></div></details>)}
    {!plans.length && <Empty kind="plans" title="No plans yet" text="Add your first plan, like Monthly or Quarterly, so you can enrol members." />}
    <details className="c ac2" id="add-plan"><summary><span className="ico"><Ic n="plus" /></span><span className="tx"><b>Add new plan</b><small>Name, days and amount</small></span><Ic n="chev-d" /></summary><div className="bd"><PlanForm label="Add plan" /></div></details>
    <ActionBar fallback="/settings"><button type="button" className="btn" onClick={() => jump('add-plan')}><Ic n="plus" />Add plan</button></ActionBar></>;
}
