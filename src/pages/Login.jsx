import { useState } from 'react';
import { Ic, Sprite, Field } from '../ui.jsx';
import { signIn } from '../lib/store.js';

export default function Login() {
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), [show, setShow] = useState(false);
  const submit = async e => {
    e.preventDefault(); if (busy) return; const f = new FormData(e.target); setBusy(true); setErr('');
    try { await signIn(String(f.get('gym')).trim(), String(f.get('user')).trim(), String(f.get('pass'))); location.hash = '/'; }
    catch (x) { setErr(x.message || 'Something went wrong. Please try again.'); } finally { setBusy(false); }
  };
  return <><Sprite /><div className="lgn"><div className="lc">
    <div className="lh"><div className="brand" style={{ padding: 0 }}><div className="mk"><Ic n="dumbbell" /></div><div><b>DOON FITNESS</b><small style={{ color: 'rgba(255,255,255,.7)' }}>Gym management</small></div></div>
      <div><h1>Run your gym from your phone.</h1><p>Add members, renew plans and send reminders in a few taps.</p></div>
      <ul><li><Ic n="check" />Members &amp; renewals</li><li><Ic n="check" />Morning / evening shifts</li><li><Ic n="check" />Payments &amp; WhatsApp reminders</li><li><Ic n="check" />Works offline, syncs automatically</li></ul></div>
    <form className="lf" onSubmit={submit} autoComplete="off">
      <div><h2>Welcome back</h2><p className="mu" style={{ marginTop: 4 }}>Sign in to manage your gym.</p></div>
      {err && <div className="msg">{err}</div>}
      <Field label="Gym ID" name="gym" required autoCapitalize="off" autoComplete="off" />
      <Field label="Username" name="user" required autoCapitalize="off" autoComplete="username" />
      <label>Password<span className="pw"><input type={show ? 'text' : 'password'} name="pass" required autoComplete="current-password" /><button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}><Ic n={show ? 'eyeoff' : 'eye'} /></button></span></label>
      <button className="btn w" style={{ marginTop: 4 }} disabled={busy}><Ic n="lock" />{busy ? 'Signing in…' : 'Sign in'}</button></form></div></div></>;
}
