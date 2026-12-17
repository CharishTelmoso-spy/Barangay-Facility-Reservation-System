import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

export const peso = (n) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(n || 0);
export const fmtDate = (s) => s ? new Date(`${s.slice(0, 10)}T00:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
export const fmtTime = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
export const fmtStamp = (s) => s ? `${fmtDate(s)}, ${fmtTime(s.slice(11, 16))}` : '—';
export const slot = (r) => `${fmtDate(r.reservation_date)} · ${fmtTime(r.start_time)} – ${fmtTime(r.end_time)}`;
/** Current Philippine time in the same format as the database. */
export const nowPH = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
export const ref = (r) => `RES-${String(r.reservation_id).padStart(4, '0')}`;

const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v5M16 3v5',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5',
  clipboard: 'M9 4h6v3H9zM9 5H5v16h14V5h-4M9 13l2 2 4-4',
  cash: 'M3 6h18v12H3zM12 9a3 3 0 100 6 3 3 0 000-6zM6 9v.01M18 15v.01',
  users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 010 7M18 15c3 .5 4 2.5 4 6',
  box: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8',
  chart: 'M4 20V4M4 20h16M8 16v-5M13 16V8M18 16v-8',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5-5',
  check: 'M5 12l5 5 9-10',
  alert: 'M12 3l10 18H2zM12 10v5M12 18v.01',
};
export const Icon = ({ name, className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" className={`shrink-0 ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[name]} /></svg>
);

const Toast = createContext(() => {});
const Confirm = createContext(async () => false);
/** Resolves to false when dismissed; otherwise true, or the typed text if an input was requested. */
export const useConfirm = () => useContext(Confirm);
function ConfirmDialog({ title, message, confirmLabel, danger, input, done }) {
  const [value, setValue] = useState('');
  const close = useCallback(() => done(false), [done]);
  return (
    <Modal title={title} onClose={close}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!input) done(true); else if (value.trim()) done(value.trim()); }}>
        <p className="text-sm text-slate-600">{message}</p>
        {input && <Field label={input} required autoFocus value={value} onChange={(e) => setValue(e.target.value)} />}
        <button autoFocus={!input} className={`btn w-full ${danger ? 'bg-red-700 text-white hover:bg-red-800' : 'btn-primary'}`}>{confirmLabel}</button>
      </form>
    </Modal>
  );
}
export const useToast = () => useContext(Toast);
export function ToastHost({ children }) {
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);
  const confirm = useCallback((options) => new Promise((resolve) => {
    setDialog({ ...options, done: (answer) => { setDialog(null); resolve(answer); } });
  }), []);
  const show = useCallback((message, error = false) => setToast({ message, error, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <Toast.Provider value={show}>
      <Confirm.Provider value={confirm}>
        {children}
        {dialog && <ConfirmDialog {...dialog} />}
      </Confirm.Provider>
      {toast && (
        <div role="status" onClick={() => setToast(null)}
          className={`fixed bottom-4 right-4 left-4 z-50 flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-xl sm:left-auto sm:max-w-md ${toast.error ? 'bg-red-700' : 'bg-emerald-700'}`}>
          <Icon name={toast.error ? 'alert' : 'check'} />{toast.message}
        </div>
      )}
    </Toast.Provider>
  );
}
/** Runs an action, shows the outcome, and reports success as true. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const act = async (fn, success, onError) => {
    setBusy(true);
    try {
      const result = await fn();
      if (success) toast(typeof success === 'function' ? success(result) : success);
      return true;
    } catch (e) {
      onError?.(e);
      toast(e.message, true);
      return false;
    } finally { setBusy(false); }
  };
  return [act, busy];
}
export function useData(path) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const reload = useCallback(() => api(path).then(setData).catch((e) => toast(e.message, true)), [path, toast]);
  useEffect(() => { setData(null); reload(); }, [reload]);
  return [data, reload];
}

const TONES = {
  'Pending Payment': 'bg-amber-100 text-amber-800', Pending: 'bg-amber-100 text-amber-800',
  Confirmed: 'bg-blue-100 text-blue-800', Completed: 'bg-emerald-100 text-emerald-800',
  Cancelled: 'bg-slate-200 text-slate-600', Available: 'bg-emerald-100 text-emerald-800',
  Verified: 'bg-emerald-100 text-emerald-800', Rejected: 'bg-red-100 text-red-800',
  Maintenance: 'bg-orange-100 text-orange-800', Inactive: 'bg-slate-200 text-slate-600',
  Paid: 'bg-emerald-100 text-emerald-800', 'Fully Refunded': 'bg-emerald-100 text-emerald-800',
  'Partially Refunded': 'bg-orange-100 text-orange-800', Forfeited: 'bg-red-100 text-red-800',
};
export const Badge = ({ children }) => (
  <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[children] || 'bg-slate-100'}`}>{children}</span>
);
export const Card = ({ title, action, children }) => (
  <section className="card">
    {(title || action) && (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-blue-900">{title}</h2>{action}
      </div>
    )}
    {children}
  </section>
);
export const Stats = ({ items }) => (
  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    {items.map(([label, value, icon = 'chart']) => (
      <div key={label} className="card flex items-center gap-4 !p-4">
        <span className="hidden rounded-xl bg-blue-50 p-3 text-blue-700 sm:block"><Icon name={icon} className="h-6 w-6" /></span>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-0.5 text-xl font-bold text-slate-900 sm:text-2xl">{value}</p>
        </div>
      </div>
    ))}
  </div>
);
/** Plain text of a rendered cell, used by the table search box. */
const textOf = (node) => Array.isArray(node) ? node.map(textOf).join('')
  : typeof node === 'object' && node ? textOf(node.props?.children) : typeof node === 'boolean' ? '' : String(node ?? '');
const Empty = ({ children }) => (
  <div className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">
    <Icon name="list" className="mx-auto mb-2 h-7 w-7 text-slate-400" />{children}
  </div>
);
export function Table({ head, rows, empty = 'No records yet.' }) {
  const [query, setQuery] = useState('');
  if (!rows) return <div aria-busy="true" aria-label="Loading" className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100" />)}</div>;
  if (!rows.length) return <Empty>{empty}</Empty>;
  const shown = rows.filter((r) => r.cells.map((c) => textOf(c)).join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <>
      {(rows.length > 5 || query) && (
        <label className="relative mb-3 block max-w-xs">
          <Icon name="search" className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
          <input type="search" aria-label="Search table" placeholder="Search…" className="input !pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      )}
      {!shown.length ? <Empty>No matches for “{query}”.</Empty> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50"><tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              {head.map((h) => <th key={h} className="px-3 py-2.5 font-semibold">{h}</th>)}
            </tr></thead>
            <tbody>{shown.map(({ key, cells }) => (
              <tr key={key} className="border-b border-slate-100 align-top last:border-0 hover:bg-blue-50/50">
                {cells.map((c, i) => <td key={i} className="px-3 py-3">{c}</td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
function Progress({ r }) {
  const steps = [['Submitted', true], ['Paid', r.payment_status === 'Paid'], ['Inspected', !!r.inspection_id],
    ['Deposit settled', !!r.refunded_at]];
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Reservation progress">
      {steps.map(([label, done], i) => (
        <li key={label} className={`border-t-4 pt-1.5 text-xs font-semibold ${done ? 'border-blue-700 text-blue-800' : 'border-slate-200 text-slate-400'}`}>
          {done ? '✓' : i + 1} {label}
        </li>
      ))}
    </ol>
  );
}
export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-slate-900/60 p-4">
      <div role="dialog" aria-label={title} className="mx-auto my-6 max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-blue-900">{title}</h3>
          <button className="btn btn-ghost" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}
export const Field = ({ label, options, ...props }) => (
  <label className="block text-sm font-medium text-slate-700">
    {label}
    {options ? (
      <select className="input" {...props}>
        {options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}
      </select>
    ) : <input className="input" {...props} />}
  </label>
);
export const Row = ({ label, value, strong }) => (
  <div className={`flex justify-between gap-4 py-0.5 ${strong ? 'border-t border-slate-200 pt-2 font-bold' : ''}`}>
    <span>{label}</span><span className="text-right">{value}</span>
  </div>
);
export function Breakdown({ r }) {
  return (
    <div className="rounded-lg bg-blue-50 p-4 text-sm">
      <Row label={`Facility: ${r.hours} hr × ${peso(r.hourly_rate)}`} value={peso(r.hours * r.hourly_rate)} />
      {r.discount_rate > 0 && <Row label="Verified resident discount (20%)" value={`− ${peso(r.hours * r.hourly_rate - r.facility_fee)}`} />}
      {r.equipment.map((e) => <Row key={e.equipment_id} label={`${e.item_name} × ${e.quantity_rented}`} value={peso(e.subtotal)} />)}
      <Row label="Security deposit (refundable)" value={peso(r.deposit_amount)} />
      <Row label="Total cash due" value={peso(r.total_due)} strong />
    </div>
  );
}
export function ReservationDetails({ r }) {
  return (
    <div className="space-y-3 text-sm">
      <p><b>{ref(r)}</b> · <Badge>{r.status}</Badge></p>
      {r.status !== 'Cancelled' && <Progress r={r} />}
      <p><b>{r.facility_name}</b><br />{slot(r)}<br /><span className="text-slate-500">Reserved by {r.resident_name}</span></p>
      <Breakdown r={r} />
      {r.status === 'Pending Payment' && <p>Pay at the Barangay Hall by <b>{fmtStamp(r.payment_deadline)}</b>.</p>}
      {r.payment_status === 'Paid' && <p>Paid in cash on {fmtStamp(r.payment_date)} · <b>{r.or_number}</b></p>}
      {r.cancel_reason && <p className="text-slate-600">{r.cancel_reason}</p>}
      {r.inspection_id && (
        <div className="rounded-lg border border-slate-200 p-4">
          <p className="mb-2 font-bold">Post-event inspection</p>
          <p className="mb-2">{r.damage_description || 'No damage reported.'}</p>
          <Row label="Security deposit" value={peso(r.security_deposit_amount)} />
          <Row label="Penalty fee" value={peso(r.penalty_fee)} />
          <Row label="Refundable amount" value={peso(r.refundable_amount)} strong />
          {r.balance_due > 0 && <Row label="Penalty not covered by deposit" value={peso(r.balance_due)} />}
          <p className="mt-2"><Badge>{r.deposit_refund_status}</Badge> {r.refunded_at && `on ${fmtStamp(r.refunded_at)}`}</p>
          <p className="mt-1 text-slate-500">Inspected by {r.inspector_name}, {fmtStamp(r.inspection_date)}</p>
        </div>
      )}
    </div>
  );
}
