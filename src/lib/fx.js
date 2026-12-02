/* Sound effects made with WebAudio (no audio files needed, works offline).
   - playSuccess() : bright "payment received" chime
   Phones only allow sound after the first touch, so a blocked sound is simply skipped. */
let ctx = null;
const AC = () => { try { if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (C) ctx = new C(); } if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); } catch { ctx = null; } return ctx; };
export const unlockAudio = () => { AC(); };

function tone(c, { f, t = 0, d = 0.4, type = 'sine', v = 0.18, to = 0 }) {
  const o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(f, t0); if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + d);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + d + 0.05);
}

export function playSuccess() {
  const c = AC(); if (!c) return;
  try {
    tone(c, { f: 300, to: 90, d: 0.18, v: 0.22 });                                   /* soft thump as the circle pops */
    [[784, 0.14], [988, 0.26], [1175, 0.38], [1568, 0.50]].forEach(([f, t]) => {      /* rising G-B-D-G chime */
      tone(c, { f, t, d: 0.7, v: 0.16 }); tone(c, { f: f * 2, t, d: 0.45, v: 0.04, type: 'triangle' });
    });
    [2093, 2637, 3136, 2349, 3520].forEach((f, i) => tone(c, { f, t: 0.72 + i * 0.07, d: 0.35, v: 0.035 }));   /* sparkle */
    if (navigator.vibrate) navigator.vibrate([40, 40, 90]);
  } catch {}
}
