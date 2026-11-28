import { useState } from 'react';
import { api } from '../api.js';
import { Badge, Card, Field, Modal, ReservationDetails, Row, Table, fmtStamp, nowPH, peso, ref, slot, useAction, useData } from '../ui.jsx';

function Schedule() {
  const [date, setDate] = useState(nowPH().slice(0, 10));
  const [list] = useData(`/schedule?date=${date}`);
  const [view, setView] = useState(null);
  return (
    <Card title="Daily facility schedule" action={<div className="w-48"><Field label="Date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></div>}>
      <Table empty="No bookings on this date." head={['Time', 'Facility', 'Resident', 'Equipment', 'Status', '']} rows={list?.map((r) => ({ key: r.reservation_id, cells: [
        <b>{r.start_time}–{r.end_time}</b>, r.facility_name, r.resident_name,
        r.equipment.map((e) => `${e.item_name} × ${e.quantity_rented}`).join(', ') || 'None',
        <Badge>{r.status}</Badge>, <button className="btn btn-ghost" onClick={() => setView(r)}>View</button>] }))} />
      {view && <Modal title="Reservation details" onClose={() => setView(null)}><ReservationDetails r={view} /></Modal>}
    </Card>
  );
}

function Returns({ r, onDone }) {
  const [counts, setCounts] = useState(Object.fromEntries(r.equipment.map((e) => [e.res_equip_id, e.returned_quantity ?? e.quantity_rented])));
  const [act, busy] = useAction();
  const submit = async (ev) => {
    ev.preventDefault();
    const returns = Object.entries(counts).map(([res_equip_id, returned_quantity]) => ({ res_equip_id, returned_quantity }));
    if (await act(() => api(`/reservations/${r.reservation_id}/returns`, { method: 'POST', body: { returns } }), 'Equipment returns logged.')) onDone();
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      {r.equipment.map((e) => (
        <Field key={e.res_equip_id} label={`${e.item_name}: units returned (of ${e.quantity_rented})`} type="number" min="0" max={e.quantity_rented} required
          value={counts[e.res_equip_id]} onChange={(ev) => setCounts({ ...counts, [e.res_equip_id]: ev.target.value })} />
      ))}
      <button className="btn btn-primary w-full" disabled={busy}>Save returns</button>
    </form>
  );
}

function Inspect({ r, onDone }) {
  const [notes, setNotes] = useState('');
  const [penalty, setPenalty] = useState('0');
  const [act, busy] = useAction();
  const missing = r.equipment.filter((e) => e.returned_quantity < e.quantity_rented);
  const fee = Number(penalty) || 0;
  const submit = async (ev) => {
    ev.preventDefault();
    if (await act(() => api('/inspections', { method: 'POST', body: { reservation_id: r.reservation_id, damage_description: notes, penalty_fee: penalty } }), 'Inspection report submitted.')) onDone();
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      {missing.length > 0 && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">Missing: {missing.map((e) => `${e.item_name} × ${e.quantity_rented - e.returned_quantity}`).join(', ')}</p>}
      <label className="block text-sm font-medium">Inspection notes / damage description
        <textarea className="input" rows="4" maxLength="1000" required={fee > 0 || missing.length > 0} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <Field label="Penalty fee (₱)" type="number" min="0" step="0.01" required value={penalty} onChange={(e) => setPenalty(e.target.value)} />
      <div className="rounded-lg bg-blue-50 p-4 text-sm">
        <Row label="Security deposit" value={peso(r.security_deposit_amount)} />
        <Row label="Penalty" value={`− ${peso(fee)}`} />
        <Row label="Refundable amount" value={peso(Math.max(r.security_deposit_amount - fee, 0))} strong />
        {fee > r.security_deposit_amount && <Row label="Penalty not covered by deposit" value={peso(fee - r.security_deposit_amount)} />}
      </div>
      <button className="btn btn-primary w-full" disabled={busy}>Submit report</button>
    </form>
  );
}

function Inspections() {
  const [list, reload] = useData('/reservations');
  const [modal, setModal] = useState(null);
  const now = nowPH();
  const open = list?.filter((r) => r.status === 'Confirmed' && `${r.reservation_date} ${r.start_time}:00` <= now);
  const done = list?.filter((r) => r.inspection_id);
  const close = () => { setModal(null); reload(); };
  return (
    <>
      <Card title="Equipment returns and pending inspections">
        <Table empty="Nothing is waiting for return or inspection." head={['Booking', 'Schedule', 'Equipment returns', 'Actions']} rows={open?.map((r) => {
          const logged = r.equipment.every((e) => e.returned_quantity !== null);
          const over = `${r.reservation_date} ${r.end_time}:00` <= now;
          return { key: r.reservation_id, cells: [
            <><b>{ref(r)}</b> {r.facility_name}<br />{r.resident_name}</>, slot(r),
            r.equipment.length ? r.equipment.map((e) => <div key={e.res_equip_id}>{e.item_name}: {e.returned_quantity ?? '—'} / {e.quantity_rented}</div>) : 'No equipment',
            <div className="flex flex-wrap gap-2">
              {r.equipment.length > 0 && <button className="btn btn-ghost" onClick={() => setModal({ type: 'returns', r })}>Log returns</button>}
              <button className="btn btn-primary" disabled={!logged || !over} onClick={() => setModal({ type: 'inspect', r })}>Inspect</button>
              {!over && <span className="text-xs text-slate-500">Available after the event ends</span>}
            </div>] };
        })} />
      </Card>
      <Card title="Submitted inspection reports">
        <Table head={['Booking', 'Notes', 'Penalty', 'Refundable', 'Refund status']} rows={done?.map((r) => ({ key: r.reservation_id, cells: [
          <><b>{ref(r)}</b> {r.facility_name}<br /><span className="text-xs text-slate-500">{fmtStamp(r.inspection_date)}</span></>,
          r.damage_description || 'No damage', peso(r.penalty_fee), peso(r.refundable_amount), <Badge>{r.deposit_refund_status}</Badge>] }))} />
      </Card>
      {modal && (
        <Modal title={`${modal.type === 'returns' ? 'Log returns' : 'Post-event inspection'} · ${ref(modal.r)}`} onClose={() => setModal(null)}>
          {modal.type === 'returns' ? <Returns r={modal.r} onDone={close} /> : <Inspect r={modal.r} onDone={close} />}
        </Modal>
      )}
    </>
  );
}

export default { title: 'Facility Personnel Portal', pages: [['Daily Schedule', Schedule], ['Returns & Inspections', Inspections]] };
