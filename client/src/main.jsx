import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { api, session } from './api.js';
import { Field, Icon, Modal, ToastHost, useAction } from './ui.jsx';
import Login from './pages/Login.jsx';
import Resident from './pages/Resident.jsx';
import Staff from './pages/Staff.jsx';
import Admin from './pages/Admin.jsx';

const PORTALS = { Resident, Staff, Admin };
const NAV = {
  Facilities: ['home', 'Choose a facility and reserve your preferred schedule.'],
  'My Reservations': ['calendar', 'Track status, payment deadlines and deposit refunds.'],
  Residency: ['shield', 'Verify your address to get the resident discount.'],
  'Daily Schedule': ['calendar', 'See who is using each facility on a given day.'],
  'Returns & Inspections': ['clipboard', 'Log returned equipment, then file the post-event report.'],
  Reservations: ['list', 'Confirm cash payments and manage bookings.'],
  'Deposit Refunds': ['cash', 'Release security deposits after inspection.'],
  'Residents & Users': ['users', 'Review proof of residency and manage accounts.'],
  Equipment: ['box', 'Manage rental stock and rates.'],
  Payments: ['cash', 'Record cash payments for bookings.'],
  Reports: ['chart', 'Facility usage and rental earnings.'],
};

function PasswordForm({ onDone }) {
  const [form, setForm] = useState({ current_password: '', new_password: '', repeat: '' });
  const [act, busy] = useAction();
  const submit = async (e) => {
    e.preventDefault();
    const ok = await act(async () => {
      if (form.new_password !== form.repeat) throw new Error('The new passwords do not match.');
      await api('/me/password', { method: 'POST', body: form });
    }, 'Password changed.');
    if (ok) onDone();
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      {[['current_password', 'Current password'], ['new_password', 'New password (at least 8 characters)'], ['repeat', 'Repeat new password']].map(([key, label]) => (
        <Field key={key} label={label} type="password" required minLength={key === 'current_password' ? undefined : 8}
          value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      ))}
      <button className="btn btn-primary w-full" disabled={busy}>Save password</button>
    </form>
  );
}

function App() {
  const [changing, setChanging] = useState(false);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!session.token);
  const [tab, setTab] = useState(0);
  const logout = () => { session.clear(); setUser(null); setTab(0); };

  useEffect(() => {
    window.addEventListener('session-expired', logout);
    if (session.token) api('/me').then(setUser).catch(() => {}).finally(() => setLoading(false));
    return () => window.removeEventListener('session-expired', logout);
  }, []);

  if (loading) return <p className="p-10 text-center text-slate-500">Loading…</p>;
  if (!user) return <Login onLogin={(u) => { setUser(u); setTab(0); }} />;
  const portal = PORTALS[user.role];
  const [title, Page] = portal.pages[tab];

  return (
    <div className="min-h-screen lg:flex">
      <aside className="bg-blue-950 text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:overflow-y-auto">
        <div className="flex items-center gap-3 px-5 py-4">
          <span className="rounded-xl bg-white p-2 text-blue-900"><Icon name="home" className="h-6 w-6" /></span>
          <div><p className="font-bold leading-tight">Barangay Reservations</p><p className="text-xs text-blue-300">{portal.title}</p></div>
        </div>
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col">
          {portal.pages.map(([label], i) => (
            <button key={label} onClick={() => { setTab(i); window.scrollTo(0, 0); }} aria-current={i === tab ? 'page' : undefined}
              className={`flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-semibold transition ${i === tab ? 'bg-white text-blue-900 shadow' : 'text-blue-100 hover:bg-blue-900'}`}>
              <Icon name={NAV[label][0]} />{label}
            </button>
          ))}
        </nav>
        <div className="border-t border-blue-900 px-5 py-5 lg:mt-auto">
          <div className="flex items-center gap-3">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-700 text-xl font-bold">{user.first_name[0]}{user.last_name[0]}</span>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold leading-tight">{user.first_name} {user.last_name}</p>
              <p className="mt-1 text-sm text-blue-300">{user.role}</p>
              <button className="mt-1 text-sm text-blue-200 underline hover:text-white" onClick={() => setChanging(true)}>Change password</button>
            </div>
          </div>
          <button className="mt-4 w-full rounded-xl border border-blue-700 px-4 py-3 text-base font-semibold hover:bg-blue-900" onClick={logout}>Log out</button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
        <div className="mx-auto max-w-6xl space-y-5">
          <div><h1 className="text-2xl font-bold text-slate-900">{title}</h1><p className="text-sm text-slate-500">{NAV[title][1]}</p></div>
          <Page key={`${user.role}-${tab}`} user={user} setUser={setUser} go={setTab} />
        </div>
      </main>
      {changing && <Modal title="Change password" onClose={() => setChanging(false)}><PasswordForm onDone={() => setChanging(false)} /></Modal>}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<ToastHost><App /></ToastHost>);
