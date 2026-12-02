import { useEffect, useState } from 'react';
import { Ic, Sprite, A, THEMES, useTheme, toggleDark, toggleLiquid, setTheme, go, back } from '../ui.jsx';
import { useOverlay, leaveTo } from '../lib/nav.js';
import { ConfirmHost, ask } from '../controls.jsx';
import { perm, requestPerm, notify, isStandalone, supported } from '../lib/notify.js';
import { useSlice, toast, signOut, syncNow } from '../lib/store.js';
import { initial } from '../lib/util.js';
import { Lightbox, MemberView, PlanHistory, ExpiredPopup } from './Overlays.jsx';
import { ActionBar } from './ActionBar.jsx';
import { useSwipeNav } from '../lib/swipe.js';
import { SuccessHost } from './Success.jsx';

const NAV = [['dashboard', 'Dashboard', 'dash', '/'], ['members', 'Members', 'users', '/members'], ['add', 'Add Member', 'userplus', '/add-member'], ['due', 'Due & Expired', 'clock', '/due'], ['shifts', 'Shifts', 'sun', '/shifts'], ['plans', 'Plans', 'tag', '/plans'], ['payments', 'Payment History', 'receipt', '/payments'], ['password', 'Password', 'lock', '/password'], ['settings', 'Settings', 'gear', '/settings']];
export async function logout() {
  const s = (await import('../lib/store.js')).getS();
  if (s.pending > 0 && !(await ask({ title: 'Log out anyway?', text: `${s.pending} change(s) are not synced yet and will be lost if you log out.`, yes: 'Log out', danger: true, icon: 'logout' }))) return;
  await signOut();
}

const selL = s => ({ settings: s.settings, profile: s.profile, online: s.online, pending: s.pending, syncing: s.syncing, authLost: s.authLost, flash: s.flash });
export default function Layout({ active, title, own, children }) {
  const s = useSlice(selL), th = useTheme(); const [more, setMore] = useState(false), [thm, setThm] = useState(false);
  const gym = s.settings.gym_name || 'DOON FITNESS', me = s.profile?.full_name || s.profile?.username || '', role = s.profile?.role || '';
  const t = title || (active === 'dashboard' ? gym : NAV.find(n => n[0] === active)?.[1]);
  useEffect(() => {   /* installed app + notifications not decided yet -> ask once in a while */
    if (!supported() || !isStandalone() || perm() !== 'default') return;
    if (Date.now() - (+localStorage.getItem('df-nask') || 0) < 3 * 864e5) return;
    const x = setTimeout(async () => {
      if (perm() !== 'default') return;
      const yes = await ask({ title: 'Allow notifications?', text: 'Get alerts for new members, renewals, payments and memberships that are about to expire.', yes: 'Allow', no: 'Not now', icon: 'bell' });
      if (!yes) return localStorage.setItem('df-nask', Date.now());
      if (await requestPerm() === 'granted') notify('Notifications are ON', 'You will now get alerts from ' + gym + '.', { force: true });
    }, 1800);
    return () => clearTimeout(x);
  }, []);
  useOverlay(more, () => setMore(false)); useOverlay(thm, () => setThm(false)); useSwipeNav(active);
  useEffect(() => { document.title = t === gym ? gym : `${t} — ${gym}`; }, [t, gym]);
  useEffect(() => { const f = e => { if (e.key === 'Escape') { setMore(false); setThm(false); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  useEffect(() => { if (!s.flash) return; const id = s.flash.id; const x = setTimeout(() => { const el = document.getElementById('ts'); if (el) { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => { el.style.display = 'none'; }, 350); } }, 3800); return () => clearTimeout(x); }, [s.flash]);
  const MAIN = ['dashboard', 'members', 'due'], showBack = !MAIN.includes(active);
  const moreOn = ['shifts', 'plans', 'payments', 'password', 'settings'].includes(active);
  /* where Back goes when there is no earlier page (after a reload / opened from a notification): More pages -> Home, others -> Members */
  const backTo = moreOn ? '/' : '/members';
  const date = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' });
  return <>
    <Sprite />
    <aside className="sb"><div className="brand"><div className="mk"><Ic n="dumbbell" /></div><div><b>{gym.toUpperCase()}</b><small>Gym management</small></div></div>
      {NAV.map(([k, l, i, to]) => <A key={k} to={to} className={active === k ? 'on' : ''}><Ic n={i} />{l}</A>)}
      <div className="ft"><button className="lk" type="button" onClick={() => setThm(true)}><Ic n="palette" />Theme</button><button className="lk dm" type="button" onClick={toggleDark}><Ic n="moon" />Dark mode</button><button className="lk" type="button" onClick={logout}><Ic n="logout" />Logout</button><div className="mu" style={{ padding: '6px 12px' }}>{me} · {role}</div></div></aside>
    <div className="wrap">
      {(!s.online || s.pending > 0 || s.authLost) && <div className={`net${s.online ? ' on' : ''}`} role="status" onClick={() => s.online && syncNow()}>
        <Ic n={s.online ? 'refresh' : 'wifioff'} />{s.authLost ? 'Session expired — log in again to sync' : !s.online ? `Offline — changes are saved here${s.pending ? ` (${s.pending} waiting)` : ''}` : s.syncing ? 'Syncing…' : `${s.pending} change(s) waiting — tap to sync`}</div>}
      <header className="hd"><div className="hl2"><div><h1>{t}</h1><div className="sub">{date}<span className="only-d"> · {me}</span></div></div></div>
        <div className="acts"><A className="btn only-d" to="/add-member"><Ic n="plus" />Add member</A></div></header>
      <main>{s.flash && <div className={`ts ${s.flash.type === 'err' ? 'err' : ''}`} id="ts" key={s.flash.id} role="status">{s.flash.msg}</div>}{children}</main></div>
    {showBack && !own && <ActionBar fallback={backTo} />}
    <MemberView /><PlanHistory /><Lightbox /><ExpiredPopup /><ConfirmHost /><SuccessHost />
    <nav className="bn" aria-label="Main">
      <A to="/" className={active === 'dashboard' ? 'on' : ''} aria-label="Home"><Ic n="home" /><span className="l">Home</span></A>
      <A to="/members" className={active === 'members' ? 'on' : ''} aria-label="Members"><Ic n="users" /><span className="l">Members</span></A>
      <A to="/add-member" className={`add ${active === 'add' ? 'on' : ''}`} aria-label="Add member"><Ic n="plus-c" /></A>
      <A to="/due" className={active === 'due' ? 'on' : ''} aria-label="Due and expired"><Ic n="clock" /><span className="l">Due</span></A>
      <button type="button" className={moreOn ? 'on' : ''} onClick={() => setMore(true)} aria-haspopup="dialog" aria-label="More"><Ic n="more" /><span className="l">More</span></button></nav>
    <div className={`sheet${more ? ' open' : ''}`} role="dialog" aria-label="More options"><div className="bk" onClick={() => setMore(false)} /><div className="pn"><div className="hdl" />
      <div className="who"><div className="av">{initial(me)}</div><div className="mn"><b>{me}</b><div className="mu">{role ? role[0].toUpperCase() + role.slice(1) + ' · ' : ''}{gym}</div></div></div>
      <div className="tl" onClick={e => { const a = e.target.closest('a'); if (a) { e.preventDefault(); leaveTo(a.getAttribute('href').slice(1)); } }}><A to="/shifts"><Ic n="sun" />Shifts</A><A to="/plans"><Ic n="tag" />Plans</A><A to="/payments"><Ic n="receipt" />Payment History</A><A to="/password"><Ic n="lock" />Password</A><A to="/settings"><Ic n="gear" />Settings</A>
        <button type="button" onClick={() => { setMore(false); setThm(true); }}><Ic n="palette" />Theme</button>
        <button type="button" className={`lqt${th.lq ? ' on' : ''}`} onClick={toggleLiquid}><Ic n="drop" />Liquid<span className="sw2" /></button>
        <button type="button" className="dm" onClick={() => { toggleDark(); setMore(false); }}><Ic n="moon" />Dark mode</button>
        <button type="button" className="out" onClick={logout}><Ic n="logout" />Log out</button></div></div></div>
    <div className={`sheet${thm ? ' open' : ''}`} role="dialog" aria-label="Themes"><div className="bk" onClick={() => setThm(false)} /><div className="pn"><div className="hdl" />
      <div className="tth"><b>Choose theme</b><small>The bottom bar stays the same in every theme</small></div>
      <div className="tg">{Object.entries(THEMES).map(([k, v]) => <button type="button" key={k} className={th.th === k ? 'on' : ''} onClick={() => setTheme(k)}><span className="sw" style={{ '--a': v[1], '--b': v[2] }} /><span>{v[0]}{k === 'glass' && <small>Light frosted glass look for the whole app</small>}</span></button>)}</div>
      <button type="button" className={`lqt lqr${th.lq ? ' on' : ''}`} onClick={toggleLiquid}><span className="ico"><Ic n="drop" /></span><span><b>Liquid effect</b><small>Buttons, icons and options turn liquid glass</small></span><span className="sw2" /></button></div></div>
  </>;
}
