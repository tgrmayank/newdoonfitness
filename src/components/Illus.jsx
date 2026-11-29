/* Small flat illustrations for empty screens. Colours come from the theme, so they follow every theme and dark mode. */
const P = 'var(--pr)', L = 'var(--okb)', B = 'var(--bo)', C = 'var(--cd)', A = 'var(--ac)';
const art = {
  members: <>
    <rect x="26" y="28" width="108" height="66" rx="12" fill={C} stroke={B} strokeWidth="2" />
    <circle cx="54" cy="55" r="12" fill={L} /><path d="M36 82c2-10 10-14 18-14s16 4 18 14z" fill={L} />
    <rect x="78" y="46" width="42" height="6" rx="3" fill={B} /><rect x="78" y="60" width="30" height="6" rx="3" fill={B} /><rect x="78" y="74" width="36" height="6" rx="3" fill={B} />
    <circle cx="130" cy="28" r="14" fill={P} /><path d="M130 22v12M124 28h12" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></>,
  clear: <>
    <circle cx="80" cy="56" r="36" fill={L} /><circle cx="80" cy="56" r="25" fill={P} />
    <path d="M69 56l8 8 15-17" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="36" cy="30" r="4" fill={A} /><circle cx="128" cy="36" r="3" fill={P} opacity=".5" /><circle cx="126" cy="90" r="4" fill={A} opacity=".7" /><circle cx="34" cy="84" r="3" fill={P} opacity=".4" /></>,
  search: <>
    <circle cx="72" cy="52" r="26" fill={C} stroke={P} strokeWidth="6" />
    <path d="M92 72l22 22" stroke={P} strokeWidth="9" strokeLinecap="round" />
    <path d="M61 52h22M65 62h14" stroke={B} strokeWidth="4" strokeLinecap="round" /></>,
  payments: <>
    <path d="M44 20h72v82l-9-6-9 6-9-6-9 6-9-6-9 6-9-6-9 6z" fill={C} stroke={B} strokeWidth="2" strokeLinejoin="round" />
    <circle cx="80" cy="44" r="13" fill={L} /><text x="80" y="50" textAnchor="middle" fontSize="16" fontWeight="700" fill={P}>₹</text>
    <rect x="58" y="66" width="44" height="5" rx="2.5" fill={B} /><rect x="64" y="77" width="32" height="5" rx="2.5" fill={B} /></>,
  plans: <g transform="rotate(-12 80 60)">
    <path d="M42 34h56a8 8 0 0 1 6 3l18 18a6 6 0 0 1 0 8l-18 18a8 8 0 0 1-6 3H42a8 8 0 0 1-8-8V42a8 8 0 0 1 8-8z" fill={C} stroke={B} strokeWidth="2" />
    <circle cx="48" cy="58" r="5" fill={L} stroke={P} strokeWidth="2" /><rect x="62" y="50" width="34" height="6" rx="3" fill={P} /><rect x="62" y="62" width="22" height="6" rx="3" fill={B} /></g>,
  shifts: <>
    <circle cx="80" cy="62" r="20" fill={A} />
    <g stroke={A} strokeWidth="5" strokeLinecap="round"><path d="M80 28v8M54 38l6 6M106 38l-6 6M40 62h8M112 62h8" /></g>
    <rect x="30" y="72" width="100" height="24" rx="8" fill={C} stroke={B} strokeWidth="2" /><rect x="44" y="82" width="40" height="5" rx="2.5" fill={B} /></>,
  lock: <>
    <path d="M62 54V44a18 18 0 0 1 36 0v10" stroke={P} strokeWidth="7" fill="none" strokeLinecap="round" />
    <rect x="50" y="54" width="60" height="44" rx="10" fill={P} /><circle cx="80" cy="73" r="6" fill="#fff" /><rect x="78" y="76" width="4" height="10" rx="2" fill="#fff" /></>,
  history: <>
    <circle cx="80" cy="56" r="34" fill={C} stroke={B} strokeWidth="2" />
    <path d="M80 36v20l13 9" stroke={P} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" /><circle cx="80" cy="56" r="3.5" fill={P} /></>,
};
export default function Illus({ kind }) {
  return <svg className="ill" viewBox="0 0 160 120" aria-hidden="true"><ellipse cx="80" cy="108" rx="46" ry="6" fill={B} opacity=".6" />{art[kind] || art.search}</svg>;
}
