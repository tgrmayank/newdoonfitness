import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import './extra.css';
import './ui2.css';
import './ui3.css';
import './perf.css';
import './success.css';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { boot } from './lib/store.js';

boot();
createRoot(document.getElementById('root')).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>);
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
