import { useState } from 'react';
import { Ic, A, Photo, Badge, Field, PayGroup, PlanSelect, ShiftSelect, Empty, go } from '../ui.jsx';
import { useS, toast, isOwner, addMember, renewMember, editMember, changePlan, deleteMember } from '../lib/store.js';
import { enrich } from '../lib/derive.js';
import { today, addDays, renewStart, inr, fmtD, fmtDTY, lefttxt } from '../lib/util.js';
import { viewPhoto } from '../components/Overlays.jsx';

function PhotoField({ member, file, setFile, rm, setRm }) {
  const [prev, setPrev] = useState('');
  const pick = e => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 25 * 1048576) { toast('Photo is too big. Please choose one under 25 MB.', 'err'); e.target.value = ''; return; } setFile(f); setPrev(URL.createObjectURL(f)); };
  return <div className="pu"><div className="pv0">{prev ? <img src={prev} alt="" /> : member && !rm ? <Photo m={member} /> : <Ic n="user" />}</div>
    <div><label className="btn o s"><Ic n="plus" />{prev || member?.photo ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" onChange={pick} style={{ display: 'none' }} /></label>
      <small>{file ? file.name + ' selected' : 'Any photo · it is shrunk automatically in the background'}</small>
      {member?.photo && !file && <label className="chk" style={{ margin: '10px 0 0', fontSize: 13 }}><input type="checkbox" checked={rm} onChange={e => setRm(e.target.checked)} />Remove current photo</label>}</div></div>;
}
const Preview = ({ plan, start, exp }) => { if (!plan || !start) return null; const b = exp ? renewStart(exp, start) : start; return <div className="pv">{inr(plan.amount)} · membership ends {fmtD(addDays(b, plan.duration_days - 1))}</div>; };

export function AddMember() {
  const s = useS(); const [plan, setPlan] = useState(''), [start, setStart] = useState(today()), [pm, setPm] = useState('cash'), [file, setFile] = useState(null), [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); if (busy) return; const f = new FormData(e.target); setBusy(true);
    try { await addMember({ name: f.get('name'), phone: f.get('phone'), alt: f.get('alt'), idn: f.get('idn'), planId: plan, shiftId: f.get('shift'), start, pm, photo: file }); toast('Member added successfully.'); go('/members'); }
    catch (x) { toast(x.message, 'err'); setBusy(false); }
  };
  return <form className="c sv" onSubmit={submit}>
    <div className="sec">Member details</div><PhotoField file={file} setFile={setFile} />
    <div className="fg"><Field label="Full name *" name="name" required autoComplete="off" /><Field label="Phone *" name="phone" type="tel" required inputMode="tel" /><Field label="Alternate phone" name="alt" type="tel" inputMode="tel" /><Field label="ID number" name="idn" /></div>
    <div className="sec" style={{ marginTop: 22 }}>Membership</div>
    <div className="fg"><label>Plan *<PlanSelect plans={s.plans} blank value={plan} onChange={e => setPlan(e.target.value)} /></label><label>Shift<ShiftSelect shifts={s.shifts} name="shift" defaultValue="" /></label><Field label="Start date *" type="date" required value={start} onChange={e => setStart(e.target.value)} /></div>
    <div className="sec" style={{ margin: '22px 0 10px' }}>Payment method</div><PayGroup value={pm} onChange={setPm} />
    <Preview plan={s.plans.find(p => p.id === plan)} start={start} />
    <div className="fa"><button className="btn" disabled={busy}><Ic n="check" />{busy ? 'Saving…' : 'Save member & record payment'}</button></div></form>;
}

const NotFound = () => <Empty icon="alert" text="Member not found."><A className="btn" to="/members">Back to members</A></Empty>;
const Head = ({ m, sub }) => <div className="c"><div className="mh"><Photo m={m} cls={m.status} onClick={e => { const i = e.currentTarget.querySelector('img'); i && viewPhoto(i.src, m.client_name); }} /><div className="mn"><b>{m.client_name}</b>{sub}</div><Badge s={m.status} /></div></div>;

export function RenewMember({ id }) {
  const s = useS(), raw = s.members.find(m => m.id === id); const [plan, setPlan] = useState(raw?.current_plan_id || ''), [fee, setFee] = useState(today()), [pm, setPm] = useState('cash'), [busy, setBusy] = useState(false);
  if (!raw) return <NotFound />; const m = enrich(raw, s), auto = !!s.settings.auto_renew_date, sd = renewStart(m.plan_expiry_date, today());
  const submit = async e => {
    e.preventDefault(); if (busy) return; setBusy(true);
    try { const exp = await renewMember({ mid: id, planId: plan, fee, note: new FormData(e.target).get('note'), pm }); toast('Membership renewed. Active until ' + fmtD(exp) + '.'); go('/members'); }
    catch (x) { toast(x.message, 'err'); setBusy(false); }
  };
  return <><Head m={m} sub={<><span className="mu">{m.phone} · {m.shift_name || 'No shift'}</span><span className="mu">Expiry {fmtD(m.plan_expiry_date)}</span></>} />
    <form className="c sv" onSubmit={submit}>
      <div className="fg"><label>Plan<PlanSelect plans={s.plans} value={plan} onChange={e => setPlan(e.target.value)} /></label>
        {!auto && <Field label="Fee paid on" type="date" required value={fee} max={today()} onChange={e => setFee(e.target.value)} />}<Field label="Note (optional)" name="note" /></div>
      <div className="mu" style={{ marginTop: 10 }}>{auto ? `New plan starts on ${fmtD(sd)} (set automatically).` : 'Select the day the member paid the fee. If the current plan is still running that day, the new plan starts right after it ends.'}</div>
      <div className="sec" style={{ margin: '22px 0 10px' }}>Payment method</div><PayGroup value={pm} onChange={setPm} />
      <Preview plan={s.plans.find(p => p.id === plan)} start={auto ? today() : fee} exp={m.plan_expiry_date} />
      <div className="fa"><button className="btn" disabled={busy}><Ic n="check" />Confirm renewal</button><A className="btn o" to="/members">Cancel</A></div></form></>;
}

export function EditMember({ id }) {
  const s = useS(), raw = s.members.find(m => m.id === id);
  const [file, setFile] = useState(null), [rm, setRm] = useState(false), [inactive, setInactive] = useState(!!raw?.inactive), [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState(raw?.current_plan_id || ''), [start, setStart] = useState(raw?.plan_start_date || today()), [pay, setPay] = useState(false), [pm, setPm] = useState('cash');
  if (!raw) return <NotFound />; const m = enrich(raw, s);
  const hist = s.payments.filter(p => p.member_id === id).sort((a, b) => a.paid_at < b.paid_at ? 1 : -1).slice(0, 8);
  const save = async e => { e.preventDefault(); if (busy) return; const f = new FormData(e.target); setBusy(true);
    try { await editMember({ mid: id, name: f.get('name'), phone: f.get('phone'), alt: f.get('alt'), idn: f.get('idn'), shiftId: f.get('shift'), inactive, photo: file, rmPhoto: rm }); toast('Member details updated.'); go('/members'); } catch (x) { toast(x.message, 'err'); setBusy(false); } };
  const plan2 = async e => { e.preventDefault(); const f = new FormData(e.target);
    try { const exp = await changePlan({ mid: id, planId: plan, start, pay, pm, pamt: f.get('pamt') }); toast('Plan changed. Active until ' + fmtD(exp) + '.'); go('/members'); } catch (x) { toast(x.message, 'err'); } };
  const del = async () => { if (!confirm('Delete this member permanently? Their payments and plan history will also be deleted.')) return; try { await deleteMember(id); toast('Member deleted.'); go('/members'); } catch (x) { toast(x.message, 'err'); } };
  return <><Head m={m} sub={<><span className="mu">{m.member_code}</span><span className="mu">{m.plan_name || 'No plan'} · {lefttxt(m.days, m.plan_expiry_date)}</span></>} />
    <form className="c sv" onSubmit={save}><h3>Member details</h3>
      <PhotoField member={raw} file={file} setFile={setFile} rm={rm} setRm={setRm} />
      <div className="fg"><Field label="Full name *" name="name" defaultValue={raw.client_name} required /><Field label="Phone *" name="phone" type="tel" defaultValue={raw.phone} required inputMode="tel" /><Field label="Alternate phone" name="alt" type="tel" defaultValue={raw.alternate_phone || ''} inputMode="tel" /><Field label="ID number" name="idn" defaultValue={raw.id_number || ''} />
        <label>Shift<ShiftSelect shifts={s.shifts} name="shift" defaultValue={raw.shift_id || ''} /></label>
        <label>Status<select value={inactive ? 'inactive' : 'on'} onChange={e => setInactive(e.target.value === 'inactive')}><option value="on">Active (follows plan dates)</option><option value="inactive">Inactive</option></select></label></div>
      <div className="fa"><button className="btn" disabled={busy}><Ic n="check" />Save changes</button><A className="btn o" to="/members">Cancel</A></div></form>
    <form className="c sv" onSubmit={plan2}><h3>Change plan</h3>
      <div className="fg"><label>New plan<PlanSelect plans={s.plans} blank value={plan} onChange={e => setPlan(e.target.value)} /></label><Field label="Start date" type="date" required value={start} onChange={e => setStart(e.target.value)} /></div>
      <Preview plan={s.plans.find(p => p.id === plan)} start={start} />
      <label className="chk"><input type="checkbox" checked={pay} onChange={e => setPay(e.target.checked)} />Also record a payment</label>
      <PayGroup value={pm} onChange={setPm} /><div className="fg" style={{ marginTop: 12 }}><Field label="Amount received (blank = plan price)" name="pamt" type="number" min="0" step="0.01" inputMode="decimal" /></div>
      <div className="fa"><button className="btn"><Ic n="refresh" />Update plan</button></div></form>
    <div className="c"><h3>Recent payments</h3>{hist.map(r => <div className="rw" key={r.id}><div className="av"><Ic n="wallet" /></div><div className="mn"><b>{r.payment_note || 'Payment'}</b><span className="mu">{r.payment_method.toUpperCase()} · {fmtDTY(r.paid_at)}</span></div><span className="amt">{inr(r.amount)}</span></div>)}{!hist.length && <p className="mu">No payments recorded.</p>}</div>
    {isOwner() && <div className="c"><h3>Delete member</h3><p className="mu" style={{ marginBottom: 12 }}>Removes this member with all payments and plan history. To keep records, set Status to Inactive instead.</p><button type="button" className="btn r" onClick={del}><Ic n="trash" />Delete member</button></div>}</>;
}
