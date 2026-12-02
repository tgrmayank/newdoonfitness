import { useEffect, useMemo, useState } from 'react';
import { Ic, A, Photo, Badge, Field, PayGroup, PlanSelect, ShiftSelect, Empty, go, replace, back, BackBtn } from '../ui.jsx';
import { DateField, Select, ask } from '../controls.jsx';
import { useS, toast, isOwner, addMember, renewMember, editMember, changePlan, deleteMember } from '../lib/store.js';
import { enrich } from '../lib/derive.js';
import { today, addDays, renewStart, inr, fmtD, fmtDTY, lefttxt } from '../lib/util.js';
import { viewPhoto } from '../components/Overlays.jsx';
import { ActionBar } from '../components/ActionBar.jsx';
import { showSuccess } from '../components/Success.jsx';
const PML = { cash: 'Cash', online: 'Online', qr: 'UPI / QR' };

function PhotoField({ member, file, setFile, rm, setRm }) {
  const prev = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);
  useEffect(() => () => { if (prev) URL.revokeObjectURL(prev); }, [prev]);
  const pick = e => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 25 * 1048576) { toast('Photo is too big. Please choose one under 25 MB.', 'err'); e.target.value = ''; return; } setFile(f); e.target.value = ''; };
  return <div className="pu"><div className="pv0">{prev ? <img src={prev} alt="" /> : member && !rm ? <Photo m={member} /> : <Ic n="user" />}</div>
    <div><label className="btn o s"><Ic n="camera" />{prev || (member?.photo && !rm) ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" onChange={pick} style={{ display: 'none' }} /></label>
      <small>{file ? file.name + ' selected' : 'Any photo · it is shrunk automatically in the background'}</small>
      {member?.photo && !file && <label className="chk" style={{ margin: '10px 0 0', fontSize: 13 }}><input type="checkbox" checked={rm} onChange={e => setRm(e.target.checked)} /><i className="cb"><Ic n="check" /></i>Remove current photo</label>}</div></div>;
}
const Preview = ({ plan, start, exp }) => { if (!plan || !start) return null; const b = exp ? renewStart(exp, start) : start; return <div className="pv"><Ic n="calendar-check" />{inr(plan.amount)} · membership ends {fmtD(addDays(b, plan.duration_days - 1))}</div>; };

const STEPS = [['Who is joining?', 'Name and phone are enough to start. You can add a photo here too.'], ['Choose the membership', 'Pick a plan, a shift and the start date.'], ['Payment', 'Check the details, then save.']];
/* Add member: three short steps, each fits one screen, so nothing needs scrolling. */
export function AddMember() {
  const s = useS();
  const [step, setStep] = useState(0), [d, setD] = useState({ name: '', phone: '', alt: '', idn: '', shift: '' });
  const [plan, setPlan] = useState(''), [start, setStart] = useState(today()), [pm, setPm] = useState('cash'), [file, setFile] = useState(null), [busy, setBusy] = useState(false);
  const set = k => e => { const v = e.target.value; setD(x => ({ ...x, [k]: v })); };
  const pl = s.plans.find(p => p.id === plan), sh = s.shifts.find(x => x.id === d.shift);
  const to = n => { setStep(n); scrollTo(0, 0); };
  const next = async () => {
    if (busy) return;
    if (step === 0) { if (!d.name.trim()) return toast('Please enter the member name.', 'err'); if (!d.phone.trim()) return toast('Please enter the phone number.', 'err');
      const dg = x => String(x || '').replace(/\D/g, '').slice(-10), mine = dg(d.phone), dup = mine.length >= 6 && s.members.find(m => dg(m.phone) === mine);
      if (dup && !(await ask({ title: 'Phone number already used', text: `${dup.client_name} already has this number. Add this member anyway?`, yes: 'Add anyway', no: 'Go back', icon: 'user' }))) return;
      return to(1); }
    if (step === 1) { if (!pl) return toast('Please choose a plan.', 'err'); if (!start) return toast('Please choose the start date.', 'err'); return to(2); }
    setBusy(true);
    try { await addMember({ name: d.name, phone: d.phone, alt: d.alt, idn: d.idn, planId: plan, shiftId: d.shift, start, pm, photo: file }); showSuccess({ title: 'Member Added!', name: d.name.trim(), amount: pl?.amount, rows: [['Plan', pl ? `${pl.plan_name} · ${pl.duration_days} days` : ''], ['Paid by', PML[pm] || pm], ['Valid till', ends]] }); replace('/members'); }
    catch (x) { toast(x.message, 'err'); setBusy(false); }
  };
  const ends = pl && start ? fmtD(addDays(start, pl.duration_days - 1)) : '';
  return <form className="sv am" onSubmit={e => { e.preventDefault(); next(); }} noValidate>
    <div className="am-pg" aria-hidden="true">{STEPS.map((_, k) => <i key={k} className={k <= step ? 'on' : ''} />)}</div>
    <div className="am-st"><small>Step {step + 1} of {STEPS.length}</small><h2>{STEPS[step][0]}</h2><p>{STEPS[step][1]}</p></div>
    {step === 0 && <div className="am-f" key="s0">
      <Field label="Full name *" value={d.name} onChange={set('name')} autoComplete="off" enterKeyHint="next" />
      <Field label="Phone number *" type="tel" inputMode="tel" value={d.phone} onChange={set('phone')} enterKeyHint="next" />
      <Field label="Alternate phone (optional)" type="tel" inputMode="tel" value={d.alt} onChange={set('alt')} enterKeyHint="next" />
      <Field label="ID number (optional)" value={d.idn} onChange={set('idn')} enterKeyHint="done" />
      <PhotoField file={file} setFile={setFile} /></div>}
    {step === 1 && <div className="am-f" key="s1">
      <label>Plan *<PlanSelect plans={s.plans} value={plan} onChange={setPlan} /></label>
      <label>Shift (optional)<ShiftSelect shifts={s.shifts} value={d.shift} onChange={v => setD(x => ({ ...x, shift: v }))} /></label>
      <label>Start date *<DateField required value={start} onChange={setStart} /></label>
      {pl && <div className="pv"><Ic n="calendar-check" />{inr(pl.amount)} · membership ends {ends}</div>}</div>}
    {step === 2 && <div className="am-f" key="s2">
      <div className="am-sum">{[['Name', d.name.trim()], ['Phone', d.phone.trim()], ['Plan', pl ? `${pl.plan_name} · ${pl.duration_days} days` : ''], ['Shift', sh ? sh.shift_name : 'No shift'], ['Ends on', ends], ['Amount', pl ? inr(pl.amount) : ''], ['Photo', file ? 'Added' : 'Not added']].map(([k, v]) => <div key={k}><span>{k}</span><b>{v || '-'}</b></div>)}</div>
      <div><div className="am-lb">How did they pay?</div><PayGroup value={pm} onChange={setPm} /></div></div>}
    <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
    <ActionBar backLabel={step ? 'Back' : 'Cancel'} backIcon={step ? 'back' : 'close'} onBack={() => step ? to(step - 1) : back('/members')}>
      <button type="button" className="btn" disabled={busy} onClick={next}>{step < 2 ? <>Next<Ic n="chev-r" /></> : <><Ic n="check" />{busy ? 'Saving…' : 'Save member'}</>}</button></ActionBar></form>;
}

const NotFound = () => <><Empty kind="search" title="Member not found" text="This member may have been deleted." /><ActionBar fallback="/members" /></>;
const Head = ({ m, sub }) => <div className="c"><div className="mh"><Photo m={m} cls={m.status} onClick={e => { const i = e.currentTarget.querySelector('img'); i && viewPhoto(i.src, m.client_name); }} /><div className="mn"><b>{m.client_name}</b>{sub}</div><Badge s={m.status} /></div></div>;

export function RenewMember({ id }) {
  const s = useS(), raw = s.members.find(m => m.id === id); const [plan, setPlan] = useState(raw?.current_plan_id || ''), [fee, setFee] = useState(today()), [pm, setPm] = useState('cash'), [busy, setBusy] = useState(false);
  if (!raw) return <NotFound />; const m = enrich(raw, s), auto = !!s.settings.auto_renew_date, sd = renewStart(m.plan_expiry_date, today());
  const submit = async e => {
    e.preventDefault(); if (busy) return; if (!plan) return toast('Please choose a plan.', 'err'); setBusy(true);
    try { const exp = await renewMember({ mid: id, planId: plan, fee, note: new FormData(e.target).get('note'), pm }); const rp = s.plans.find(p => p.id === plan); showSuccess({ title: 'Renewal Successful!', name: m.client_name, amount: rp?.amount, rows: [['Plan', rp ? `${rp.plan_name} · ${rp.duration_days} days` : ''], ['Paid by', PML[pm] || pm], ['Active until', fmtD(exp)]] }); back('/members'); }
    catch (x) { toast(x.message, 'err'); setBusy(false); }
  };
  return <><Head m={m} sub={<><span className="mu">{m.phone} · {m.shift_name || 'No shift'}</span><span className="mu">Expiry {fmtD(m.plan_expiry_date)}</span></>} />
    <form className="c sv" id="rn-form" onSubmit={submit}>
      <div className="fg"><label>Plan<PlanSelect plans={s.plans} value={plan} onChange={setPlan} /></label>
        {!auto && <label>Fee paid on<DateField required value={fee} max={today()} onChange={setFee} /></label>}<Field label="Note (optional)" name="note" /></div>
      <div className="mu" style={{ marginTop: 10 }}>{auto ? `New plan starts on ${fmtD(sd)} (set automatically).` : 'Select the day the member paid the fee. If the current plan is still running that day, the new plan starts right after it ends.'}</div>
      <div className="sec" style={{ margin: '22px 0 10px' }}>Payment method</div><PayGroup value={pm} onChange={setPm} />
      <Preview plan={s.plans.find(p => p.id === plan)} start={auto ? today() : fee} exp={m.plan_expiry_date} />
      </form><ActionBar fallback="/members"><button className="btn" form="rn-form" disabled={busy}><Ic n="check" />Confirm renewal</button></ActionBar></>;
}

export function EditMember({ id }) {
  const s = useS(), raw = s.members.find(m => m.id === id);
  const [file, setFile] = useState(null), [rm, setRm] = useState(false), [inactive, setInactive] = useState(!!raw?.inactive), [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState(raw?.current_plan_id || ''), [start, setStart] = useState(raw?.plan_start_date || today()), [pay, setPay] = useState(false), [pm, setPm] = useState('cash'), [pbusy, setPbusy] = useState(false);
  if (!raw) return <NotFound />; const m = enrich(raw, s);
  const hist = s.payments.filter(p => p.member_id === id).sort((a, b) => a.paid_at < b.paid_at ? 1 : -1).slice(0, 8);
  const save = async e => { e.preventDefault(); if (busy) return; const f = new FormData(e.target); if (!String(f.get('name') || '').trim() || !String(f.get('phone') || '').trim()) return toast('Name and phone are required.', 'err'); setBusy(true);
    try { await editMember({ mid: id, name: f.get('name'), phone: f.get('phone'), alt: f.get('alt'), idn: f.get('idn'), shiftId: f.get('shift'), inactive, photo: file, rmPhoto: rm }); toast('Member details updated.'); back('/members'); } catch (x) { toast(x.message, 'err'); setBusy(false); } };
  const plan2 = async e => { e.preventDefault(); if (pbusy) return; if (!plan) return toast('Please choose a plan.', 'err'); const f = new FormData(e.target); setPbusy(true);
    try { const exp = await changePlan({ mid: id, planId: plan, start, pay, pm, pamt: f.get('pamt') }); toast('Plan changed. Active until ' + fmtD(exp) + '.'); back('/members'); } catch (x) { toast(x.message, 'err'); setPbusy(false); } };
  const del = async () => { if (!(await ask({ title: 'Delete this member?', text: 'Their payments and plan history will also be deleted. This cannot be undone.', yes: 'Delete', danger: true }))) return; try { await deleteMember(id); toast('Member deleted.'); replace('/members'); } catch (x) { toast(x.message, 'err'); } };
  return <><Head m={m} sub={<><span className="mu">{m.member_code}</span><span className="mu">{m.plan_name || 'No plan'} · {lefttxt(m.days, m.plan_expiry_date)}</span></>} />
    <form className="c sv" id="ed-form" onSubmit={save}><h3>Member details</h3>
      <PhotoField member={raw} file={file} setFile={setFile} rm={rm} setRm={setRm} />
      <div className="fg"><Field label="Full name *" name="name" defaultValue={raw.client_name} required /><Field label="Phone *" name="phone" type="tel" defaultValue={raw.phone} required inputMode="tel" /><Field label="Alternate phone" name="alt" type="tel" defaultValue={raw.alternate_phone || ''} inputMode="tel" /><Field label="ID number" name="idn" defaultValue={raw.id_number || ''} />
        <label>Shift<ShiftSelect shifts={s.shifts} name="shift" defaultValue={raw.shift_id || ''} /></label>
        <label>Status<Select label="Member status" icon="user" value={inactive ? 'inactive' : 'on'} onChange={v => setInactive(v === 'inactive')} options={[{ value: 'on', label: 'Active', sub: 'Follows plan dates' }, { value: 'inactive', label: 'Inactive', sub: 'Paused member' }]} /></label></div>
      </form>
    <form className="c sv" onSubmit={plan2}><h3>Change plan</h3>
      <div className="fg"><label>New plan<PlanSelect plans={s.plans} value={plan} onChange={setPlan} /></label><label>Start date<DateField required value={start} onChange={setStart} /></label></div>
      <Preview plan={s.plans.find(p => p.id === plan)} start={start} />
      <label className="chk"><input type="checkbox" checked={pay} onChange={e => setPay(e.target.checked)} /><i className="cb"><Ic n="check" /></i>Also record a payment</label>
      <PayGroup value={pm} onChange={setPm} /><div className="fg" style={{ marginTop: 12 }}><Field label="Amount received (blank = plan price)" name="pamt" type="number" min="0" step="0.01" inputMode="decimal" /></div>
      <div className="fa"><button className="btn" disabled={pbusy}><Ic n="refresh" />{pbusy ? 'Updating…' : 'Update plan'}</button></div></form>
    <div className="c"><h3>Recent payments</h3>{hist.map(r => <div className="rw" key={r.id}><div className="av"><Ic n="receipt" /></div><div className="mn"><b>{r.payment_note || 'Payment'}</b><span className="mu">{String(r.payment_method || '').toUpperCase()} · {fmtDTY(r.paid_at)}</span></div><span className="amt">{inr(r.amount)}</span></div>)}{!hist.length && <p className="mu">No payments recorded.</p>}</div>
    {isOwner() && <div className="c"><h3>Delete member</h3><p className="mu" style={{ marginBottom: 12 }}>Removes this member with all payments and plan history. To keep records, set Status to Inactive instead.</p><button type="button" className="btn r" onClick={del}><Ic n="trash" />Delete member</button></div>}
    <ActionBar fallback="/members"><button className="btn" form="ed-form" disabled={busy}><Ic n="check" />Save changes</button></ActionBar></>;
}
