import { useEffect, useState } from 'react';
import { Ic, A, Field, useTheme, toggleDark, toggleLiquid } from '../ui.jsx';
import { useS, toast, isOwner, saveSettings, toggleSetting, changePassword, installApp, syncNow, signOut } from '../lib/store.js';
import { initial } from '../lib/util.js';
import { supported, perm, requestPerm, notify, prefOn, setPrefOn, isIOS, isStandalone } from '../lib/notify.js';
import { logout } from '../components/Layout.jsx';
import { ActionBar } from '../components/ActionBar.jsx';

export function Password() {
  const s = useS(); const [o, setO] = useState(''), [n, setN] = useState(''), [c, setC] = useState(''), [sh, setSh] = useState({}), [busy, setBusy] = useState(false);
  const r = { len: n.length >= 8, case: /[a-z]/.test(n) && /[A-Z]/.test(n), num: /\d/.test(n), sym: /[^A-Za-z0-9]/.test(n) };
  let sc = Object.values(r).filter(Boolean).length; if (n.length >= 12 && sc >= 3) sc = Math.min(4, sc + (sc < 4 ? 1 : 0)); if (!r.len) sc = Math.min(sc, 1);
  const same = c && c === n, diff = !o || n !== o, L = ['Weak', 'Fair', 'Good', 'Strong'], lv = Math.max(1, sc);
  const submit = async e => { e.preventDefault(); setBusy(true); try { await changePassword(o, n); toast('Password changed.'); setO(''); setN(''); setC(''); } catch (x) { toast(x.message, 'err'); } setBusy(false); };
  const pw = (id, label, val, set, ac) => <label>{label}<span className="pw"><input type={sh[id] ? 'text' : 'password'} value={val} onChange={e => set(e.target.value)} required autoComplete={ac} /><button type="button" aria-label={sh[id] ? 'Hide password' : 'Show password'} onClick={() => setSh({ ...sh, [id]: !sh[id] })}><Ic n={sh[id] ? 'eyeoff' : 'eye'} /></button></span></label>;
  return <div className="pwp"><div className="c pwh"><div className="pwi"><Ic n="lock" /></div><div className="mn"><b>Keep your account secure</b><span className="mu">Signed in as {s.profile.full_name || s.profile.username} · {s.profile.role}</span></div></div>
    <form className="c sv pwf" id="pw-form" onSubmit={submit} autoComplete="off"><h3>Change password</h3><div className="pwg">
      {pw('o', 'Current password', o, setO, 'current-password')}{pw('n', 'New password', n, setN, 'new-password')}
      <div className="pwm" aria-live="polite"><div className={'pbar' + (n ? ' s' + lv : '')}><i /><i /><i /><i /></div><span className={n ? 's' + lv : ''}>{n ? L[lv - 1] + ' password' : 'Enter a new password'}</span></div>
      <ul className="pwr">{[['len', 'At least 8 characters'], ['case', 'Upper and lower case letters'], ['num', 'At least one number'], ['sym', 'One symbol (! @ # $ %)']].map(([k, t]) => <li key={k} className={r[k] ? 'ok' : ''}><Ic n={r[k] ? 'check-c' : 'info'} />{t}</li>)}</ul>
      {pw('c', 'Confirm new password', c, setC, 'new-password')}
      <div className={'pmt' + (c ? (same ? ' ok' : ' no') : '')} aria-live="polite">{c ? (same ? (n === o ? 'New password must be different from the current one' : 'Passwords match') : 'Passwords do not match yet') : ''}</div></div>
      </form>
    <ActionBar fallback="/"><button className="btn" form="pw-form" disabled={busy || !(o && r.len && same && diff)}><Ic n="lock" />Update password</button></ActionBar>
    <div className="c pwt"><h3>Safety tips</h3><ul>{['Use 12 or more characters. A short sentence works well.', 'Do not reuse a password from another app or website.', 'Never share it. Staff should have their own login.', 'Change it right away if you think someone else knows it.'].map(t => <li key={t}><Ic n="check" /><span>{t}</span></li>)}</ul></div></div>;
}

const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
/* big, clear "install this app" card at the top of Settings */
function InstallCard({ done, ready, open, onInstall }) {
  if (done) return null;   /* already installed: the card is not shown at all */
  const steps = ios ? ['Open this page in Safari', 'Tap the Share button (square with an arrow)', 'Tap "Add to Home Screen", then "Add"'] : ['Tap the ⋮ menu of your browser', 'Tap "Install app" or "Add to Home screen"', 'Tap "Install"'];
  return <div className="ins"><div className="ins-h"><span className="ins-i"><Ic n="dumbbell" /></span><div className="ins-t"><b>Install the app on your phone</b><small>Get an app icon on your home screen. No Play Store needed.</small></div></div>
    <ul className="ins-f"><li><Ic n="check" />Opens full screen like a real app</li><li><Ic n="check" />Works offline, syncs when internet is back</li><li><Ic n="check" />Fast start and phone alerts</li></ul>
    <button type="button" className="ins-b" onClick={onInstall} aria-expanded={open}><Ic n="download" />{ready ? 'Install app' : open ? 'Follow the steps below' : 'Install app'}</button>
    {open && !ready && <div className="ins-s"><b>{ios ? 'On iPhone / iPad' : 'On your phone'}</b><ol>{steps.map(x => <li key={x}>{x}</li>)}</ol></div>}</div>;
}
/* installed = running as the app, or the phone told us it was installed (remembered). A fresh install prompt from the browser means it is NOT installed (e.g. it was uninstalled). */
const isInstalled = s => { if (standalone()) { try { localStorage.setItem('df-inst', '1'); } catch {} return true; } if (s.installEvent) return false; let f = false; try { f = localStorage.getItem('df-inst') === '1'; } catch {} return !!(s.installed || f); };
export function Settings() {
  const s = useS(), th = useTheme(), own = isOwner(), gs = s.settings, gym = gs.gym_name || 'DOON FITNESS';
  const [busy, setBusy] = useState(false), [hint, setHint] = useState(false), [np, setNp] = useState(perm()), [pref, setPref] = useState(prefOn());
  const nz = v => v || 'Not set';
  const save = async e => { e.preventDefault(); const f = new FormData(e.target); try { await saveSettings({ gym_name: f.get('gym_name'), phone: f.get('phone'), email: f.get('email'), upi: f.get('upi'), address: f.get('address') }); toast('Settings saved.'); } catch (x) { toast(x.message, 'err'); } };
  const sw = [['auto_renew_date', 'clock', 'Auto renewal date', 'No date needed while renewing, it is set automatically', 'Choose the date the member paid the fee while renewing'], ['expired_popup', 'bell', 'Expired members popup', 'A popup lists expired members when the app is opened', 'No popup when the app is opened']];
  const flip = async (col, on) => { try { await toggleSetting(col, on); toast(`${sw.find(x => x[0] === col)[2]} is ${on ? 'ON.' : 'OFF.'}`); } catch (x) { toast(x.message, 'err'); } };
  const install = async () => { if (standalone() || s.installed) return toast('App is already installed on this device.'); if (s.installEvent) return installApp(); setHint(true); };
  const askNotif = async () => {
    if (isIOS && !isStandalone()) return toast('iPhone: first tap Share → Add to Home Screen, then open the app from the home screen.', 'err');
    if (!supported()) return toast('This browser does not support notifications.', 'err');
    const r = await requestPerm(); setNp(r);
    if (r === 'granted') { setPrefOn(true); setPref(true); toast('Notifications are ON.'); notify('Notifications are ON', 'You will get alerts for members, payments and expiry.', { force: true }); }
    else toast(r === 'denied' ? 'Blocked. Phone Settings → Apps → DOON FITNESS → Notifications → Allow.' : 'Notifications not allowed yet.', 'err');
  };
  const flipNotif = () => { if (np !== 'granted') return askNotif(); setPrefOn(!pref); setPref(!pref); toast(`Notifications are ${!pref ? 'ON' : 'OFF'}.`); };
  const testNotif = async () => {
    if (isIOS && !isStandalone()) return toast('iPhone: first tap Share → Add to Home Screen, then open the app from the home screen.', 'err');
    if (!supported()) return toast('This browser does not support notifications.', 'err');
    if (perm() !== 'granted') return askNotif();
    const ok = await notify('Test notification ✅', 'Great! Notifications are working on this phone.', { force: true, tag: 'df-test' });
    toast(ok ? 'Test sent. Check your notification bar.' : 'Could not show it. Check the phone notification settings.', ok ? 'ok' : 'err');
  };
  const doSync = async () => { setBusy(true); await syncNow(true); setBusy(false); toast(s.online ? 'Everything is up to date.' : 'You are offline. Changes will sync when internet is back.'); };
  return <>
    <div className="c sg"><div className="mk lgmk">{initial(gym)}</div><div className="mn"><b>{gym}</b><span className="mu">Signed in as {s.profile.full_name || s.profile.username} · {s.profile.role}</span></div></div>
    <InstallCard done={isInstalled(s)} ready={!!s.installEvent} open={hint} onInstall={install} />
    {own && <details className="c ac2"><summary><span className="ico"><Ic n="dumbbell" /></span><span className="tx"><b>Gym profile</b><small>Tap to edit name, phone, email, UPI, address</small></span><Ic n="chev-d" /></summary>
      <div className="bd"><div className="vd" style={{ margin: '0 0 16px' }}><div><span>Phone</span><b>{nz(gs.phone)}</b></div><div><span>Email</span><b>{nz(gs.email)}</b></div><div><span>UPI ID</span><b>{nz(gs.upi_id)}</b></div><div><span>Address</span><b>{nz(gs.address)}</b></div></div>
        <form className="sv" onSubmit={save} key={gs.updated_at}><div className="fg"><Field label="Gym name" name="gym_name" defaultValue={gs.gym_name || ''} /><Field label="Phone" name="phone" type="tel" defaultValue={gs.phone || ''} inputMode="tel" /><Field label="Email" name="email" type="email" defaultValue={gs.email || ''} /><Field label="UPI ID" name="upi" defaultValue={gs.upi_id || ''} /><Field label="Address" name="address" defaultValue={gs.address || ''} /></div><div className="fa"><button className="btn"><Ic n="check" />Save profile</button></div></form></div></details>}
    <div className="c lr">
      <button type="button" className={`rr tgs${np === 'granted' && pref ? ' on' : ''}`} role="switch" aria-checked={np === 'granted' && pref} onClick={flipNotif}><span className="ico"><Ic n="bell" /></span><span className="tx"><b>Notifications</b><small>{np === 'granted' ? (pref ? 'ON · new members, renewals, payments, expiry alerts' : 'OFF · tap to turn on') : np === 'denied' ? 'Blocked in phone settings · tap for help' : np === 'unsupported' ? 'Not supported in this browser' : 'Tap to allow notifications'}</small></span><span className="sw2" /></button>
      <button type="button" className="rr" onClick={testNotif}><span className="ico"><Ic n="check-c" /></span><span className="tx"><b>Send test notification</b><small>Tap to check if notifications reach this phone</small></span></button>
      {own && sw.map(([col, ic, t, onT, offT]) => { const on = !!gs[col]; return <button type="button" key={col} className={`rr tgs${on ? ' on' : ''}`} role="switch" aria-checked={on} onClick={() => flip(col, !on)}><span className="ico"><Ic n={ic} /></span><span className="tx"><b>{t}</b><small>{on ? 'ON · ' + onT : 'OFF · ' + offT}</small></span><span className="sw2" /></button>; })}
      {own && <A className="rr" to="/plans"><span className="ico"><Ic n="tag" /></span><span className="tx"><b>Membership plans</b><small>{s.plans.filter(p => p.status === 'active').length} active · add, edit or remove</small></span><Ic n="chev-r" /></A>}
      <A className="rr" to="/shifts"><span className="ico"><Ic n="sun" /></span><span className="tx"><b>Shifts</b><small>{s.shifts.filter(p => p.status === 'active').length} active · timings and seats</small></span><Ic n="chev-r" /></A>
      <A className="rr" to="/password"><span className="ico"><Ic n="lock" /></span><span className="tx"><b>Change password</b><small>Keep your account safe</small></span><Ic n="chev-r" /></A>
      <button type="button" className="rr" onClick={doSync} disabled={busy}><span className="ico"><Ic n="sync" /></span><span className="tx"><b>Sync now</b><small>{s.pending ? `${s.pending} change(s) waiting` : s.online ? 'All changes are saved online' : 'Offline — will sync automatically'}</small></span></button>
      <button type="button" className={`rr lqt${th.lq ? ' on' : ''}`} onClick={toggleLiquid}><span className="ico"><Ic n="drop" /></span><span className="tx"><b>Liquid effect</b><small>Buttons, icons and options turn liquid glass</small></span><span className="sw2" /></button>
      <button type="button" className="rr dm" onClick={toggleDark}><span className="ico"><Ic n="moon" /></span><span className="tx"><b>Dark mode</b><small>Switch light / dark look</small></span></button>
      <button type="button" className="rr out only-m" onClick={logout}><span className="ico"><Ic n="logout" /></span><span className="tx"><b>Log out</b></span></button></div></>;
}
