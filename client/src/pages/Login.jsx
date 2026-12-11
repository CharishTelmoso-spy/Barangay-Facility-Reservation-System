import { useEffect, useState } from 'react';
import { api, session } from '../api.js';
import { Field, Icon, useAction } from '../ui.jsx';

const DEMOS = [
  ['Resident', 'juan@demo.ph', 'Juan Dela Cruz', 'users'],
  ['Staff', 'maria@demo.ph', 'Maria Santos', 'clipboard'],
  ['Admin', 'admin@demo.ph', 'Barangay Admin', 'shield'],
];

export default function Login({ onLogin }) {
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', password: '' });
  const [register, setRegister] = useState(false);
  const [demo, setDemo] = useState(false);
  const [show, setShow] = useState(false);
  const [act, busy] = useAction();
  useEffect(() => { api('/config').then((c) => setDemo(c.demo)).catch(() => {}); }, []);

  const enter = (path, body) => act(async () => {
    const { token, user } = await api(path, { method: 'POST', body });
    session.token = token;
    onLogin(user);
  });
  const input = (name, label, type = 'text') => (
    <Field label={label} type={type} required value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} />
  );

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col justify-center bg-linear-to-br from-blue-950 via-blue-900 to-blue-700 p-8 text-white lg:p-16">
        <span className="mb-5 w-fit rounded-2xl bg-white p-3 text-blue-900"><Icon name="home" className="h-9 w-9" /></span>
        <p className="text-sm font-semibold uppercase tracking-widest text-blue-300">Barangay Services</p>
        <h1 className="mt-2 text-3xl font-bold lg:text-4xl">Barangay Facility Reservation System</h1>
        <p className="mt-3 max-w-md text-blue-100">Book community facilities and equipment online.</p>
        <ul className="mt-8 hidden max-w-md space-y-4 sm:block">
          {[['calendar', 'Reserve in minutes', 'Check open schedules before you book.'],
            ['cash', 'Pay at the Barangay Hall', 'Settle in cash within 3 days to confirm.'],
            ['shield', 'Resident discount', 'Verified residents get 20% off facility rates.']].map(([icon, head, body]) => (
            <li key={head} className="flex gap-4">
              <span className="h-fit rounded-lg bg-white/10 p-2.5"><Icon name={icon} /></span>
              <div><p className="font-semibold">{head}</p><p className="text-sm text-blue-200">{body}</p></div>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-xs text-blue-300">IT104 Advanced Database Systems project</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-5">
          <div><h2 className="text-2xl font-bold text-slate-900">{register ? 'Create resident account' : 'Log in'}</h2><p className="text-sm text-slate-500">{register ? 'Fill in your details to start reserving.' : 'Welcome. Enter your account details.'}</p></div>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); enter(register ? '/auth/register' : '/auth/login', form); }}>
            {register && <div className="grid grid-cols-2 gap-3">{input('first_name', 'First name')}{input('last_name', 'Last name')}</div>}
            {input('email', 'Email', 'email')}
            {input('password', 'Password', show ? 'text' : 'password')}
            <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />Show characters</label>
            <button className="btn btn-primary w-full" disabled={busy}>{register ? 'Register' : 'Log in'}</button>
          </form>
          <button className="text-sm font-semibold text-blue-800 hover:underline" onClick={() => setRegister(!register)}>
            {register ? 'I already have an account' : 'New resident? Register here'}
          </button>
          {demo && (
            <div className="card">
              <p className="mb-3 text-sm font-bold text-slate-700">One-click demo login</p>
              <div className="space-y-2">
                {DEMOS.map(([role, email, name, icon]) => (
                  <button key={role} disabled={busy} className="btn btn-ghost w-full !justify-between"
                    onClick={() => enter('/auth/login', { email, password: 'demo123' })}>
                    <span className="flex items-center gap-2 text-blue-800"><Icon name={icon} />{role}</span><span className="font-normal text-slate-500">{name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
