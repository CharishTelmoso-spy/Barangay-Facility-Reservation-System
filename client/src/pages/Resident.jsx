import { useEffect, useRef, useState } from 'react';
import { api, openDocument } from '../api.js';
import { Badge, Card, Field, Icon, Modal, ReservationDetails, Row, Stats, Table, fmtDate, fmtStamp, peso, ref, slot, useAction, useConfirm, useData } from '../ui.jsx';

const START_TIMES = Array.from({ length: 33 }, (_, i) => `${String(5 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const END_TIMES = Array.from({ length: 33 }, (_, i) => `${String(6 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const datePH = (days = 0) => {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const part = (type) => Number(parts.find((item) => item.type === type).value);
  return new Date(Date.UTC(part('year'), part('month') - 1, part('day') + days)).toISOString().slice(0, 10);
};
const earliestDate = () => datePH();
const latestDate = () => datePH(365);
const initialReservationDate = (existing) => {
  const earliest = earliestDate();
  const latest = latestDate();
  return existing?.reservation_date >= earliest && existing.reservation_date <= latest
    ? existing.reservation_date : earliest;
};
const timeOptions = (list) => list.map((t) => [t, new Date(`2000-01-01T${t}`).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })]);

function Countdown({ deadline, onExpire }) {
  const [, tick] = useState(0);
  const expirationHandled = useRef(false);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(t); }, []);
  const ms = Date.parse(`${deadline.replace(' ', 'T')}+08:00`) - Date.now();
  useEffect(() => {
    if (ms <= 0 && !expirationHandled.current) {
      expirationHandled.current = true;
      onExpire?.();
    }
  }, [ms, onExpire]);
  if (ms <= 0) return <span className="font-semibold text-red-700">Deadline reached — checking reservation status</span>;
  const days = Math.floor(ms / 86400e3);
  const hours = Math.floor(ms / 3600e3) % 24;
  const minutes = Math.floor(ms / 60000) % 60;
  const remaining = days
    ? `${days} day${days === 1 ? '' : 's'}, ${hours} hr ${minutes} min left`
    : `Less than 1 day left · ${hours} hr ${minutes} min`;
  return <span className={`font-semibold ${ms < 86400e3 ? 'text-red-700' : 'text-amber-700'}`}>{remaining}</span>;
}

function BookingForm({ user, facilities, equipment, existing, initialFacility, onDone }) {
  const [form, setForm] = useState({
    facility_id: existing?.facility_id ?? initialFacility ?? facilities[0]?.facility_id,
    reservation_date: initialReservationDate(existing),
    start_time: existing?.start_time ?? '09:00', end_time: existing?.end_time ?? '12:00',
  });
  const [qty, setQty] = useState({});
  const [avail, setAvail] = useState(null);
  const [act, busy] = useAction();
  const set = (k) => (e) => setForm((current) => {
    const next = { ...current, [k]: e.target.value };
    if (k === 'start_time' && minutes(next.end_time) < minutes(next.start_time) + 60) {
      next.end_time = END_TIMES.find((time) => minutes(time) >= minutes(next.start_time) + 60) ?? '22:00';
    }
    return next;
  });

  useEffect(() => {
    let live = true;
    setAvail(null);
    const q = new URLSearchParams({ facility_id: form.facility_id, date: form.reservation_date, start: form.start_time, end: form.end_time, exclude: existing?.reservation_id ?? 0 });
    if (form.reservation_date) api(`/availability?${q}`).then((a) => live && setAvail(a)).catch(() => {});
    return () => { live = false; };
  }, [form, existing]);

  const facility = facilities.find((f) => f.facility_id === Number(form.facility_id));
  const hours = Math.max(0, (Date.parse(`2000-01-01T${form.end_time}`) - Date.parse(`2000-01-01T${form.start_time}`)) / 3600e3);
  const conflict = avail?.booked.find((b) => b.start_time < form.end_time && b.end_time > form.start_time);
  const rate = existing ? existing.hourly_rate : facility.hourly_rate;
  const discount = existing ? existing.discount_rate : user.is_verified_resident ? 0.2 : 0;
  const deposit = existing ? existing.deposit_amount : facility.security_deposit_rate;
  const facilityFee = Math.round(hours * rate * (1 - discount) * 100) / 100;
  const equipmentFee = existing ? existing.equipment_fee
    : equipment.reduce((n, e) => n + (Number(qty[e.equipment_id]) || 0) * e.rental_rate_per_unit, 0);

  const submit = async (e) => {
    e.preventDefault();
    const body = { ...form, equipment: Object.entries(qty).map(([equipment_id, quantity]) => ({ equipment_id, quantity: Number(quantity) || 0 })) };
    const ok = await act(() => api(existing ? `/reservations/${existing.reservation_id}` : '/reservations', { method: existing ? 'PUT' : 'POST', body }),
      (r) => existing ? 'Reservation rescheduled.' : `${ref(r)} submitted. Pay by ${fmtStamp(r.payment_deadline)}.`);
    if (ok) onDone();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Facility" value={form.facility_id} onChange={set('facility_id')} disabled={!!existing}
        options={facilities.map((f) => [f.facility_id, `${f.facility_name} (${peso(f.hourly_rate)}/hr)`])} />
      <div className="grid grid-cols-3 gap-3">
        <Field label="Date" type="date" required min={earliestDate()} max={latestDate()} value={form.reservation_date} onChange={set('reservation_date')} />
        <Field label="Start" value={form.start_time} onChange={set('start_time')} options={timeOptions(START_TIMES)} />
        <Field label="End" value={form.end_time} onChange={set('end_time')}
          options={timeOptions(END_TIMES.filter((time) => minutes(time) >= minutes(form.start_time) + 60))} />
      </div>
      {avail && (
        <p className={`rounded-lg p-3 text-sm ${conflict ? 'bg-red-50 text-red-800' : 'bg-slate-50'}`}>
          {conflict ? 'Schedule conflict. ' : ''}
          {avail.booked.length ? `Already booked on this date: ${avail.booked.map((b) => `${b.start_time}–${b.end_time}`).join(', ')}` : 'No bookings on this date yet.'}
        </p>
      )}
      {!existing && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-bold">Equipment (optional, flat rate per unit per booking)</legend>
          {equipment.filter((e) => e.status === 'Available').map((e) => (
            <label key={e.equipment_id} className="flex items-center justify-between gap-3 text-sm">
              <span>{e.item_name}<span className="block text-xs text-slate-500">{peso(e.rental_rate_per_unit)} each · {avail ? `${avail.equipment[e.equipment_id]} free for this time` : 'Checking availability for this time…'}</span></span>
              <input type="number" min="0" step="1" max={avail?.equipment[e.equipment_id]} className="input !w-24" placeholder="0"
                value={qty[e.equipment_id] ?? ''} onChange={(ev) => setQty({ ...qty, [e.equipment_id]: ev.target.value })} />
            </label>
          ))}
        </fieldset>
      )}
      <div className="rounded-lg bg-blue-50 p-4 text-sm">
        <Row label={`Facility fee (${hours} hr)${discount ? ', 20% resident discount applied' : ''}`} value={peso(facilityFee)} />
        <Row label="Equipment" value={peso(equipmentFee)} />
        <Row label="Security deposit (refundable)" value={peso(deposit)} />
        <Row label="Total cash due" value={peso(facilityFee + equipmentFee + deposit)} strong />
      </div>
      <p className="text-xs text-slate-500">{existing ? 'Rescheduling keeps your original payment deadline.' : 'You have 3 days (until 5:00 PM on the third day) to pay in cash at the Barangay Hall, or the booking is cancelled.'}</p>
      <button className="btn btn-primary w-full" disabled={busy || !!conflict || hours < 1}>{existing ? 'Save new schedule' : 'Submit reservation'}</button>
    </form>
  );
}

const LOOKS = {
  'Function Hall': ['home', 'from-blue-800 to-blue-500'], Sports: ['shield', 'from-sky-800 to-sky-500'],
  'Meeting Room': ['users', 'from-indigo-800 to-indigo-500'], Outdoor: ['calendar', 'from-teal-800 to-teal-500'],
};

function Browse({ user, go }) {
  const [facilities] = useData('/facilities');
  const [equipment] = useData('/equipment');
  const [booking, setBooking] = useState(null);
  if (!facilities || !equipment) return <p>Loading…</p>;
  const open = facilities.filter((f) => f.status === 'Available');
  return (
    <>
      {!user.is_verified_resident && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
          Verify your residency to get 20% off facility rates. <button className="font-bold text-blue-800 underline" onClick={() => go(2)}>Upload proof</button>
        </p>
      )}
      <ol className="grid gap-3 sm:grid-cols-3">
        {[['Reserve', 'Pick a facility, date, time and equipment.'], ['Pay in cash', 'Visit the Barangay Hall within 3 days.'], ['Use and return', 'Your deposit is refunded after inspection.']].map(([head, body], i) => (
          <li key={head} className="card flex gap-3 !p-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-700 text-sm font-bold text-white">{i + 1}</span>
            <div><p className="font-bold">{head}</p><p className="text-sm text-slate-500">{body}</p></div>
          </li>
        ))}
      </ol>
      <p className="text-sm text-slate-500">Facility availability is checked against reservations for your selected date and time.</p>
      {!open.length && <p className="card text-center text-sm text-slate-500">No facilities are currently available for reservation. Please check again later.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {open.map((f) => (
          <article key={f.facility_id} className="card flex flex-col overflow-hidden !p-0 transition hover:-translate-y-0.5 hover:shadow-lg">
            <div className={`flex items-center justify-between bg-linear-to-br px-5 py-6 text-white ${(LOOKS[f.category] || ['home', 'from-slate-700 to-slate-500'])[1]}`}>
              <Icon name={(LOOKS[f.category] || ['home'])[0]} className="h-10 w-10 opacity-90" /><Badge>{f.status}</Badge>
            </div>
            <div className="flex flex-1 flex-col gap-2 p-5">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{f.category}</span>
              <h3 className="font-bold text-slate-900">{f.facility_name}</h3>
              <p className="flex items-center gap-2 text-sm text-slate-600"><Icon name="users" className="h-4 w-4" />Up to {f.capacity} persons</p>
              <p className="text-2xl font-bold text-blue-800">
                {user.is_verified_resident ? <><s className="mr-2 text-sm font-normal text-slate-400">{peso(f.hourly_rate)}</s>{peso(f.hourly_rate * 0.8)}</> : peso(f.hourly_rate)}
                <span className="text-sm font-normal text-slate-500"> / hour</span>
              </p>
              <p className="mb-2 text-sm text-slate-500">Refundable deposit {peso(f.security_deposit_rate)}</p>
              <button className="btn btn-primary mt-auto" onClick={() => setBooking(f.facility_id)}>Reserve</button>
            </div>
          </article>
        ))}
      </div>
      <Card title="Equipment for rent">
        <p className="mb-3 text-sm text-slate-500">Available equipment is calculated for your selected reservation date and time.</p>
        <Table head={['Item', 'Total stock', 'Rate per unit', 'Status']} rows={equipment.map((e) => ({ key: e.equipment_id,
          cells: [e.item_name, e.total_quantity, peso(e.rental_rate_per_unit), <Badge>{e.status}</Badge>] }))} />
      </Card>
      {booking && (
        <Modal title="New reservation" onClose={() => setBooking(null)}>
          <BookingForm user={user} facilities={open} equipment={equipment} initialFacility={booking} onDone={() => { setBooking(null); go(1); }} />
        </Modal>
      )}
    </>
  );
}

function Bookings({ user }) {
  const [list, reload] = useData('/reservations');
  const [facilities] = useData('/facilities');
  const [view, setView] = useState(null);
  const [edit, setEdit] = useState(null);
  const [act] = useAction();
  const confirm = useConfirm();
  const pending = list?.filter((r) => r.status === 'Pending Payment') ?? [];
  const cancel = async (r) => {
    if (!await confirm({ title: `Cancel ${ref(r)}?`, message: 'The schedule will be released for other residents. This cannot be undone.', confirmLabel: 'Yes, cancel reservation', danger: true })) return;
    if (await act(() => api(`/reservations/${r.reservation_id}/cancel`, { method: 'POST', body: {} }), 'Reservation cancelled.')) reload();
  };
  return (
    <>
      {pending.map((r) => (
        <div key={r.reservation_id} className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          <p><b>{ref(r)} · {r.facility_name}</b>: pay <b>{peso(r.total_due)}</b> at the Barangay Hall by <b>{fmtStamp(r.payment_deadline)}</b> Philippine time.</p>
          <p><Countdown deadline={r.payment_deadline} /></p>
        </div>
      ))}
      <Card title="My reservations" action={<button className="btn btn-ghost" onClick={reload}>Refresh</button>}>
        <Table head={['Ref', 'Facility and schedule', 'Total', 'Status', 'Payment deadline', 'Actions']} rows={list?.map((r) => ({ key: r.reservation_id, cells: [
          <span className="whitespace-nowrap">{ref(r)}</span>,
          <><b>{r.facility_name}</b><br />{slot(r)}<br /><span className="text-xs text-slate-500">Booked {fmtDate(r.date_booked)}</span></>,
          peso(r.total_due),
          <div>
            <Badge>{r.status}</Badge>
            {r.status === 'Cancelled' && r.cancel_reason?.startsWith('Auto-cancelled: unpaid') && (
              <p className="mt-1 text-xs font-semibold text-red-700">Expired unpaid</p>
            )}
          </div>,
          r.status === 'Pending Payment'
            ? <div><Countdown deadline={r.payment_deadline} onExpire={reload} /><p className="mt-1 text-xs text-slate-500">Pay by {fmtStamp(r.payment_deadline)} PH time</p></div>
            : r.payment_status === 'Paid'
              ? <span className="text-sm text-emerald-700">Paid{r.payment_date ? ` · ${fmtStamp(r.payment_date)}` : ''}</span>
              : r.status === 'Cancelled' && r.cancel_reason?.startsWith('Auto-cancelled: unpaid')
                ? <span className="font-semibold text-red-700">Expired — payment not received</span>
                : <span className="text-slate-500">No payment due</span>,
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-ghost" onClick={() => setView(r)}>View</button>
            {r.status === 'Pending Payment' && <>
              <button className="btn btn-ghost" onClick={() => setEdit(r)}>Reschedule</button>
              <button className="btn btn-danger" onClick={() => cancel(r)}>Cancel</button>
            </>}
          </div>] }))} />
      </Card>
      {view && <Modal title="Reservation details" onClose={() => setView(null)}><ReservationDetails r={view} /></Modal>}
      {edit && facilities && (
        <Modal title={`Reschedule ${ref(edit)}`} onClose={() => setEdit(null)}>
          <BookingForm user={user} facilities={facilities} equipment={[]} existing={edit} onDone={() => { setEdit(null); reload(); }} />
        </Modal>
      )}
    </>
  );
}

function Residency({ user, setUser }) {
  const [file, setFile] = useState(null);
  const [act, busy] = useAction();
  useEffect(() => { api('/me').then(setUser).catch(() => {}); }, [setUser]);
  const upload = (e) => {
    e.preventDefault();
    act(async () => {
      if (file.size > 3 * 1024 * 1024) throw new Error('File must be 3 MB or smaller.');
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      setUser(await api('/me/residency', { method: 'POST', body: { data } }));
    }, 'Uploaded. Waiting for admin review.');
  };
  const status = !user.residency_doc_url && user.verification_status === 'Pending' ? 'Not submitted' : user.verification_status;
  return (
    <>
      <Stats items={[['Verification', status, 'shield'], ['Facility discount', user.is_verified_resident ? '20%' : 'None', 'cash']]} />
      <Card title="Proof of residency">
        <p className="mb-3 text-sm">Upload a barangay certificate, valid ID showing your address, or utility bill (PNG, JPG or PDF, up to 3 MB). The discount applies to reservations made after approval.</p>
        {user.is_verified_resident ? <p className="mb-3 text-sm font-semibold text-emerald-700">You are verified. Uploading a new file sends your account back for review.</p> : null}
        <form onSubmit={upload} className="flex flex-wrap items-end gap-3">
          <Field label="Document" type="file" required accept=".png,.jpg,.jpeg,.pdf" onChange={(e) => setFile(e.target.files[0])} />
          <button className="btn btn-primary" disabled={busy || !file}>Upload</button>
          {user.residency_doc_url && <button type="button" className="btn btn-ghost" onClick={() => act(() => openDocument(user.user_id))}>Download current file</button>}
        </form>
      </Card>
    </>
  );
}

export default { title: 'Resident Portal', pages: [['Facilities', Browse], ['My Reservations', Bookings], ['Residency', Residency]] };
