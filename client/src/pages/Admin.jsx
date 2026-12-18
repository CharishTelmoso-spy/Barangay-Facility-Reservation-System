import { useEffect, useState } from 'react';
import { api, openDocument } from '../api.js';
import { Badge, Breakdown, Card, Field, Modal, ReservationDetails, Row, Stats, Table, fmtStamp, nowPH, peso, ref, slot, useAction, useConfirm, useData } from '../ui.jsx';

function PaymentForm({ r, onDone }) {
  const [or, setOr] = useState('');
  const [cash, setCash] = useState(String(r.total_due));
  const [errors, setErrors] = useState({});
  const [act, busy] = useAction();
  const receiptPattern = /^No\. \d{4}-\d{4}$/;
  const submit = async (e) => {
    e.preventDefault();
    const receiptNumber = or.trim();
    const cashAmount = Number(cash);
    const validationErrors = {};
    if (!receiptNumber) validationErrors.receiptNumber = 'Enter the official receipt number printed on the receipt.';
    else if (!receiptPattern.test(receiptNumber)) validationErrors.receiptNumber = 'Use the format No. YYYY-####, for example No. 2026-0001.';
    if (!cash.trim()) validationErrors.cashReceived = 'Enter the cash amount received.';
    else if (!Number.isFinite(cashAmount)) validationErrors.cashReceived = 'Enter a valid numeric cash amount.';
    else if (cashAmount < r.total_due) validationErrors.cashReceived = `Enter at least ${peso(r.total_due)} to cover the total due.`;
    if (Object.keys(validationErrors).length) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    if (await act(
      () => api(`/reservations/${r.reservation_id}/payment`, { method: 'POST', body: { or_number: receiptNumber, cash_received: cash } }),
      (x) => `Payment recorded under ${x.or_number}. Change: ${peso(x.change)}`,
      (error) => {
        const message = error?.message || 'Payment could not be recorded. Check the fields and try again.';
        if (/receipt number|already recorded|already exists/i.test(message)) setErrors({ receiptNumber: message });
        else if (/cash received/i.test(message)) setErrors({ cashReceived: message });
        else setErrors({ form: message });
      },
    )) onDone();
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <p className="text-sm">{r.resident_name} · {r.facility_name}<br />{slot(r)}</p>
      <Breakdown r={r} />
      <Field label="Official Receipt (OR) number" required placeholder="No. 2026-0001" pattern="No\. \d{4}-\d{4}"
        aria-invalid={Boolean(errors.receiptNumber)} aria-describedby={errors.receiptNumber ? 'receipt-number-error' : undefined}
        className={`input ${errors.receiptNumber ? 'border-red-500 focus:border-red-600 focus:ring-red-100' : ''}`}
        value={or} disabled={busy} onChange={(e) => { setOr(e.target.value); setErrors((current) => ({ ...current, receiptNumber: '', form: '' })); }} />
      {errors.receiptNumber && <p id="receipt-number-error" role="alert" className="text-xs text-red-700">{errors.receiptNumber}</p>}
      <Field label="Cash received (₱)" className={`input cash-number ${errors.cashReceived ? 'border-red-500 focus:border-red-600 focus:ring-red-100' : ''}`}
        type="number" step="0.01" min={r.total_due} required autoComplete="off"
        aria-invalid={Boolean(errors.cashReceived)} aria-describedby={errors.cashReceived ? 'cash-received-error' : undefined}
        value={cash} disabled={busy} onChange={(e) => { setCash(e.target.value); setErrors((current) => ({ ...current, cashReceived: '', form: '' })); }} />
      {errors.cashReceived && <p id="cash-received-error" role="alert" className="text-xs text-red-700">{errors.cashReceived}</p>}
      <Row label="Change" value={peso(Math.max(Number(cash) - r.total_due, 0))} />
      {errors.form && <p role="alert" className="text-sm text-red-700">{errors.form}</p>}
      <button className="btn btn-primary w-full" disabled={busy}>Record payment and confirm</button>
    </form>
  );
}

function Reservations() {
  const [list, reload] = useData('/reservations');
  const [config] = useData('/config');
  const [filter, setFilter] = useState('All');
  const [modal, setModal] = useState(null);
  const [act, busy] = useAction();
  const confirm = useConfirm();
  const post = async (path, body, message) => { await act(() => api(path, { method: 'POST', body }), message); reload(); };
  const count = (s) => list?.filter((r) => r.status === s).length ?? '…';
  const reject = async (r) => {
    const reason = await confirm({ title: `Reject ${ref(r)}?`, message: 'The resident will see your reason.', input: 'Reason for rejection', confirmLabel: 'Reject reservation', danger: true });
    if (reason) post(`/reservations/${r.reservation_id}/cancel`, { reason }, 'Reservation rejected.');
  };
  return (
    <>
      <Stats items={[['Pending payment', count('Pending Payment'), 'cash'], ['Confirmed', count('Confirmed'), 'calendar'], ['Completed', count('Completed'), 'check'], ['Cancelled', count('Cancelled'), 'alert']]} />
      <Card title="Reservations" action={
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Status" value={filter} onChange={(e) => setFilter(e.target.value)} options={['All', 'Pending Payment', 'Confirmed', 'Completed', 'Cancelled']} />
          <button className="btn btn-primary" disabled={busy} onClick={() => post('/admin/expire', {}, (x) => x.cancelled.length ? `Cancelled ${x.cancelled.length} expired booking(s): ${x.cancelled.map((id) => ref({ reservation_id: id })).join(', ')}` : 'No expired bookings found.')}>Check Expired Bookings</button>
        </div>}>
        <Table head={['REF-ID', 'Resident', 'Facility and schedule', 'Total', 'Status', 'Actions']}
          rows={list?.filter((r) => filter === 'All' || r.status === filter).map((r) => ({ key: r.reservation_id, cells: [
            <span className="whitespace-nowrap">{ref(r)}</span>, r.resident_name,
            <><b>{r.facility_name}</b><br />{slot(r)}</>, peso(r.total_due),
            <><Badge>{r.status}</Badge>{r.status === 'Pending Payment' && <p className={`mt-1 text-xs ${r.payment_deadline < nowPH() ? 'font-bold text-red-700' : 'text-slate-500'}`}>Due {fmtStamp(r.payment_deadline)}</p>}
              {r.or_number && <p className="mt-1 text-xs text-slate-500">{r.or_number}</p>}</>,
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-ghost" onClick={() => setModal({ type: 'view', r })}>DETAILS</button>
              {r.status === 'Pending Payment' && <>
                <button className="btn btn-primary" onClick={() => setModal({ type: 'pay', r })}>Record payment</button>
                <button className="btn btn-danger" onClick={() => reject(r)}>Reject</button>
                {config?.demo && <button className="btn btn-ghost" title="Demo only: moves the deadline into the past" onClick={() => post(`/demo/reservations/${r.reservation_id}/make-overdue`, {}, 'Deadline moved to the past. Click Check Expired Bookings.')}>Make overdue (demo)</button>}
              </>}
            </div>] }))} />
      </Card>
      {modal && (
        <Modal title={modal.type === 'pay' ? `Cash payment · ${ref(modal.r)}` : 'Reservation details'} onClose={() => setModal(null)}>
          {modal.type === 'pay' ? <PaymentForm r={modal.r} onDone={() => { setModal(null); reload(); }} /> : <ReservationDetails r={modal.r} />}
        </Modal>
      )}
    </>
  );
}

function Refunds() {
  const [list, reload] = useData('/reservations');
  const [act, busy] = useAction();
  const confirm = useConfirm();
  const done = list?.filter((r) => r.inspection_id).sort((a, b) => (b.deposit_refund_status === 'Pending') - (a.deposit_refund_status === 'Pending'));
  const process = async (r) => {
    const message = r.refundable_amount > 0 ? `Confirm you handed ${peso(r.refundable_amount)} in cash to ${r.resident_name}?` : `Record the deposit of ${ref(r)} as forfeited?`;
    const refund = r.refundable_amount > 0;
    if (await confirm({ title: refund ? 'Release deposit refund' : 'Forfeit deposit', message, confirmLabel: refund ? 'Yes, cash was released' : 'Record as forfeited', danger: !refund }) && await act(() => api(`/inspections/${r.inspection_id}/refund`, { method: 'POST' }), 'Deposit processed.')) reload();
  };
  return (
    <Card title="Security deposit refunds and deductions">
      <Table empty="No inspection reports yet." head={['Booking', 'Inspection notes', 'Deposit', 'Penalty', 'Refundable', 'Status']} rows={done?.map((r) => ({ key: r.inspection_id, cells: [
        <><b>{ref(r)}</b> {r.resident_name}<br />{r.facility_name}<br /><span className="text-xs text-slate-500">{r.or_number}</span></>,
        <>{r.damage_description || 'No damage'}{r.balance_due > 0 && <p className="text-xs font-bold text-red-700">Collect separately: {peso(r.balance_due)}</p>}</>,
        peso(r.security_deposit_amount), peso(r.penalty_fee), <b>{peso(r.refundable_amount)}</b>,
        r.deposit_refund_status === 'Pending'
          ? <button className="btn btn-primary" disabled={busy} onClick={() => process(r)}>{r.refundable_amount > 0 ? 'Record cash refund' : 'Record forfeiture'}</button>
          : <><Badge>{r.deposit_refund_status}</Badge><p className="mt-1 text-xs text-slate-500">{fmtStamp(r.refunded_at)}</p></>] }))} />
    </Card>
  );
}

function Residents() {
  const [users, reload] = useData('/users');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', password: '', role: 'Staff' });
  const [act, busy] = useAction();
  const run = async (fn, message) => { const ok = await act(fn, message); if (ok) reload(); return ok; };
  const decide = (u, status) => run(() => api(`/users/${u.user_id}/verification`, { method: 'PUT', body: { status } }), `${u.first_name}: ${status}.`);
  const name = (u) => `${u.first_name} ${u.last_name}`;
  const residents = users?.filter((u) => u.role === 'Resident').sort((a, b) => (b.verification_status === 'Pending') - (a.verification_status === 'Pending'));
  return (
    <>
      <Card title="Residency verification">
        <Table head={['Resident', 'Document', 'Status', 'Actions']} rows={residents?.map((u) => ({ key: u.user_id, cells: [
          <><b>{name(u)}</b><br />{u.email}</>,
          u.residency_doc_url ? <button className="btn btn-ghost" onClick={() => act(() => openDocument(u.user_id))}>Download proof</button> : 'Not submitted',
          <Badge>{u.verification_status}</Badge>,
          <div className="flex gap-2">
            <button className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-50"
              title={!u.residency_doc_url ? 'The resident must upload proof before approval.' : u.verification_status === 'Verified' ? 'This resident is already verified.' : undefined}
              disabled={busy || !u.residency_doc_url || u.verification_status === 'Verified'}
              onClick={() => decide(u, 'Verified')}>Approve</button>
            <button className="btn btn-danger" disabled={busy || u.verification_status === 'Rejected'} onClick={() => decide(u, 'Rejected')}>Reject</button>
          </div>] }))} />
      </Card>
      <Card title="User accounts" action={<button className="btn btn-primary" onClick={() => setAdding(true)}>Add user</button>}>
        <Table head={['Name', 'Email', 'Role']} rows={users?.map((u) => ({ key: u.user_id, cells: [name(u), u.email, u.role] }))} />
      </Card>
      {adding && (
        <Modal title="Add user" onClose={() => setAdding(false)}>
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('/users', { method: 'POST', body: form }), 'User added.')) setAdding(false); }}>
            {[['first_name', 'First name'], ['last_name', 'Last name'], ['email', 'Email', 'email'], ['password', 'Password', 'password']].map(([k, label, type]) =>
              <Field key={k} label={label} type={type || 'text'} required value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />)}
            <Field label="Role" value={form.role} options={['Staff', 'Admin', 'Resident']} onChange={(e) => setForm({ ...form, role: e.target.value })} />
            <button className="btn btn-primary w-full" disabled={busy}>Save</button>
          </form>
        </Modal>
      )}
    </>
  );
}

const CONFIG = {
  facilities: { title: 'Facilities', id: 'facility_id', fields: [
    ['facility_name', 'Facility name'], ['category', 'Category'], ['capacity', 'Capacity', 'number'],
    ['hourly_rate', 'Hourly rate (₱)', 'money'], ['security_deposit_rate', 'Security deposit (₱)', 'money'],
    ['status', 'Status', ['Available', 'Maintenance', 'Inactive']]] },
  equipment: { title: 'Equipment', id: 'equipment_id', fields: [
    ['item_name', 'Item name'], ['total_quantity', 'Total quantity', 'number'],
    ['rental_rate_per_unit', 'Rate per unit (₱)', 'money'], ['status', 'Status', ['Available', 'Maintenance']]] },
};

function Manage({ type }) {
  const { title, id, fields } = CONFIG[type];
  const [rows, reload] = useData(`/${type}`);
  const [form, setForm] = useState(null);
  const [act, busy] = useAction();
  const blank = Object.fromEntries(fields.map(([k, , t]) => [k, Array.isArray(t) ? t[0] : '']));
  const save = async (e) => {
    e.preventDefault();
    const edit = form[id];
    if (await act(() => api(edit ? `/${type}/${edit}` : `/${type}`, { method: edit ? 'PUT' : 'POST', body: form }), 'Saved.')) { setForm(null); reload(); }
  };
  return (
    <Card title={title} action={<button className="btn btn-primary" onClick={() => setForm(blank)}>Add new</button>}>
      <Table head={[...fields.map((f) => f[1]), 'Actions']} rows={rows?.map((row) => ({ key: row[id], cells: [
        ...fields.map(([k, , t]) => Array.isArray(t) ? <Badge>{row[k]}</Badge> : t === 'money' ? peso(row[k]) : row[k]),
        <button className="btn btn-ghost" onClick={() => setForm(row)}>Edit</button>] }))} />
      {form && (
        <Modal title={`${form[id] ? 'Edit' : 'Add'} ${title.toLowerCase()}`} onClose={() => setForm(null)}>
          <form onSubmit={save} className="space-y-3">
            {fields.map(([k, label, t]) => (
              <Field key={k} label={label} required value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                {...(Array.isArray(t) ? { options: t } : t ? { type: 'number', min: k === 'capacity' ? 1 : 0, step: t === 'money' ? '0.01' : '1' } : {})} />
            ))}
            <button className="btn btn-primary w-full" disabled={busy}>Save</button>
          </form>
        </Modal>
      )}
    </Card>
  );
}
const Facilities = () => <Manage type="facilities" />;
const Equipment = () => <Manage type="equipment" />;

function Reports() {
  const [range, setRange] = useState({ from: '', to: '' });
  const invalid = range.from && range.to && range.from > range.to;
  const [query, setQuery] = useState('');
  useEffect(() => { if (!invalid) setQuery(new URLSearchParams(Object.entries(range).filter(([, v]) => v)).toString()); }, [range, invalid]);
  const [data] = useData(`/reports?${query}`);
  const sum = (k) => data?.facilities.reduce((n, f) => n + f[k], 0) ?? 0;
  const max = Math.max(1, ...(data?.facilities.map((f) => f.total) ?? []));
  const csv = () => {
    const rows = [['Facility', 'Paid bookings', 'Hours', 'Facility rental', 'Equipment rental', 'Penalties retained', 'Total'],
      ...data.facilities.map((f) => [f.facility_name, f.bookings, f.hours, f.facility_earnings, f.equipment_earnings, f.penalties_retained, f.total])];
    const quote = (v) => `"${String(v).replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(quote).join(',')).join('\r\n')], { type: 'text/csv' }));
    a.download = 'facility-earnings.csv';
    a.click();
  };
  return (
    <>
      <Card title="Report period (by event date)" action={<button className="btn btn-ghost" disabled={!data} onClick={csv}>Export CSV</button>}>
        <div className="flex flex-wrap gap-3">
          {['from', 'to'].map((k) => <Field key={k} label={k === 'from' ? 'From' : 'To'} type="date" value={range[k]} onChange={(e) => setRange({ ...range, [k]: e.target.value })} />)}
        </div>
        {invalid && <p className="mt-2 text-sm text-red-700">The start date is after the end date.</p>}
      </Card>
      <Stats items={[['Total earnings', peso(sum('total')), 'cash'], ['Paid bookings', sum('bookings'), 'check'], ['Hours reserved', sum('hours'), 'calendar'], ['Deposits held', peso(data?.deposits.held), 'shield']]} />
      <Card title="Facility usage and rental earnings">
        <Table head={['Facility', 'Bookings', 'Hours', 'Facility rental', 'Equipment', 'Penalties', 'Total']} rows={data?.facilities.map((f) => ({ key: f.facility_id, cells: [
          <div className="min-w-48"><b>{f.facility_name}</b><div className="mt-1 h-2 rounded bg-slate-100"><div className="h-2 rounded bg-blue-700" style={{ width: `${(f.total / max) * 100}%` }} /></div></div>,
          f.bookings, f.hours, peso(f.facility_earnings), peso(f.equipment_earnings), peso(f.penalties_retained), <b>{peso(f.total)}</b>] }))} />
        <p className="mt-3 text-xs text-slate-500">Includes paid bookings, including upcoming ones in the selected period. Refundable deposits are not earnings. Deposits refunded: {peso(data?.deposits.refunded)}.</p>
      </Card>
      <Card title="Equipment utilization">
        <Table head={['Item', 'Units rented', 'Earnings']} rows={data?.equipment.map((e) => ({ key: e.item_name, cells: [e.item_name, e.units, peso(e.earnings)] }))} />
      </Card>
    </>
  );
}

function Payments() {
  const [list, reload] = useData('/reservations');
  const [act, busy] = useAction();
  const [modal, setModal] = useState(null);
  const paid = list?.filter((r) => r.or_number || r.status === 'Confirmed' || r.status === 'Completed');
  const pending = list?.filter((r) => r.status === 'Pending Payment');
  const sortedReservations = [...(list ?? [])].sort((a, b) => a.reservation_id - b.reservation_id);
  return (
    <>
      <Stats items={[['Paid', paid?.length ?? 0, 'cash'], ['Pending payment', pending?.length ?? 0, 'alert'], ['Total', list?.length ?? 0, 'calendar']]} />
      <Card title="Payments" action={<button className="btn btn-ghost" onClick={() => reload()}>Refresh</button>}>
        <Table head={['REF-ID', 'Resident', 'Facility', 'Total Due', 'OR Number', 'Status', 'Actions']} rows={sortedReservations.map((r) => ({ key: r.reservation_id, cells: [
          <span className="whitespace-nowrap">{ref(r)}</span>, r.resident_name, r.facility_name, peso(r.total_due),
          <><span className="whitespace-nowrap">{r.or_number || '—'}</span>{r.or_number && <p className="mt-1 text-xs text-slate-500">{fmtStamp(r.payment_deadline || new Date().toISOString())}</p>}</>,
          <Badge>{r.status}</Badge>,
          <div className="flex gap-2">
            <button className="btn btn-ghost" onClick={() => setModal({ type: 'details', r })}>DETAILS</button>
            {r.status === 'Pending Payment' && <button className="btn btn-primary" onClick={() => setModal({ type: 'pay', r })}>Record payment</button>}
          </div>] }))} />
      </Card>
      {modal && (
        <Modal title={modal.type === 'pay' ? `Cash payment · ${ref(modal.r)}` : `Reservation details · ${ref(modal.r)}`} onClose={() => setModal(null)}>
          {modal.type === 'pay'
            ? <PaymentForm r={modal.r} onDone={() => { setModal(null); reload(); }} />
            : <ReservationDetails r={modal.r} />}
        </Modal>
      )}
    </>
  );
}

export default { title: 'Administrator Dashboard', pages: [['Reservations', Reservations], ['Deposit Refunds', Refunds],
  ['Residents & Users', Residents], ['Facilities', Facilities], ['Equipment', Equipment], ['Payments', Payments], ['Reports', Reports]] };
