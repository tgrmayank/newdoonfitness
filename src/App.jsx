import { useRoute } from './ui.jsx';
import { useS } from './lib/store.js';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Members from './pages/Members.jsx';
import { AddMember, RenewMember, EditMember } from './pages/MemberForms.jsx';
import { Shifts, Plans } from './pages/ShiftsPlans.jsx';
import Payments, { PaymentDetail } from './pages/Payments.jsx';
import { Password, Settings } from './pages/Account.jsx';
import { Ic } from './ui.jsx';

export default function App() {
  const s = useS(), r = useRoute();
  if (!s.configured) return <div className="lgn"><div className="c" style={{ maxWidth: 480, margin: 'auto' }}><h2>Setup needed</h2><p className="mu" style={{ marginTop: 8 }}>Add <b>VITE_SUPABASE_URL</b> and <b>VITE_SUPABASE_ANON_KEY</b> in Vercel → Project → Settings → Environment Variables, then redeploy.</p></div></div>;
  if (!s.ready) return <div className="lgn"><div className="mu" style={{ margin: 'auto' }}>Loading…</div></div>;
  if (!s.session || !s.profile) return <Login />;
  const [, seg, id] = r.path.split('/'); const q = r.q;
  const PAGES = {
    '': ['dashboard', null, <Dashboard />],
    members: ['members', null, <Members key="members" p="members" q={q} />],
    due: ['due', null, <Members key="due" p="due" q={q} />],
    'add-member': ['add', 'Add Member', <AddMember />, true],
    renew: ['renew', 'Renew membership', <RenewMember id={id} />, true],
    edit: ['edit', 'Edit member', <EditMember id={id} />, true],
    shifts: ['shifts', null, <Shifts />, true], plans: ['plans', null, <Plans />, true], payments: ['payments', 'Payment History', <Payments />, true], payment: ['payments', 'Payment details', <PaymentDetail id={id} />, true],
    password: ['password', null, <Password />, true], settings: ['settings', null, <Settings />],
  };
  const pg = (Object.prototype.hasOwnProperty.call(PAGES, seg || '') && PAGES[seg || '']) || ['dashboard', 'Not found', <div className="c em"><Ic n="alert" /><p>Page not found.</p><a className="btn" href="#/">Go to dashboard</a></div>];
  return <Layout active={pg[0]} title={pg[1]} own={pg[3]}>{pg[2]}</Layout>;
}
