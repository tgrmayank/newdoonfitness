import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Ic, back } from '../ui.jsx';

/* Bottom action bar: Back on the left, the page's main button on the right.
   - normal use: pinned to the bottom of the screen (replaces the floating tab bar on that page)
   - inline: sticks to the bottom inside a full-screen sheet */
export function ActionBar({ children, fallback = '/', backLabel = 'Back', backIcon = 'back', onBack, hideBack, inline }) {
  useEffect(() => {
    if (inline) return;
    document.body.classList.add('has-ab');
    return () => document.body.classList.remove('has-ab');
  }, [inline]);
  const bar = <div className={`abar${inline ? ' in' : ''}`} role="toolbar" aria-label="Page actions"><div className="abi">
    {!hideBack && <button type="button" className={`btn o ab-b${children ? '' : ' only'}`} onClick={onBack || (() => back(fallback))}><Ic n={backIcon} />{backLabel}</button>}{children}</div></div>;
  return inline ? bar : createPortal(bar, document.body);
}
