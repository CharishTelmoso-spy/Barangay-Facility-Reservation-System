// End-to-end API tests for the five business rules. Uses a throwaway database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'brgy-'));
process.env.DB_PATH = join(dir, 'test.db');
process.env.UPLOAD_DIR = join(dir, 'uploads');
const { createApp } = await import('../server/app.js');
const { seed } = await import('../server/seed.js');
const { db, get, run, all } = await import('../server/db.js');
const { todayPH, addDays, paymentDeadline } = await import('../server/time.js');

let server, base;
const token = {};
async function call(who, method, path, body) {
  const res = await fetch(base + path, { method, body: body && JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...(who && { Authorization: `Bearer ${token[who]}` }) } });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, body: type.includes('json') ? await res.json() : await res.arrayBuffer() };
}
before(async () => {
  seed({ sample: true });
  server = createApp({ demo: true }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}/api`;
  for (const name of ['juan', 'maria', 'admin', 'ana', 'pedro']) {
    token[name] = (await call(null, 'POST', '/auth/login', { email: `${name}@demo.ph`, password: 'demo123' })).body.token;
    assert.ok(token[name], `login ${name}`);
  }
});
after(() => { server.close(); db.close(); rmSync(dir, { recursive: true, force: true }); });

const date = addDays(todayPH(), 20);
const booking = (extra) => ({ facility_id: 1, reservation_date: date, start_time: '09:00', end_time: '12:00', equipment: [], ...extra });
let first;

test('authentication and role checks', async () => {
  assert.equal((await call(null, 'GET', '/reservations')).status, 401);
  assert.equal((await call(null, 'POST', '/auth/login', { email: 'juan@demo.ph', password: 'bad' })).status, 401);
  assert.equal((await call('juan', 'GET', '/users')).status, 403);
  assert.equal((await call('maria', 'POST', '/reservations/6/payment', {})).status, 403);
  assert.equal((await call('juan', 'GET', '/reservations/2')).status, 403);
  const list = (await call('juan', 'GET', '/reservations')).body;
  assert.ok(list.length && list.every((r) => r.user_id === 1));
  const reg = await call(null, 'POST', '/auth/register', { first_name: 'A', last_name: 'B', email: 'x@y.ph', password: 'secret1', role: 'Admin' });
  assert.equal(reg.body.user.role, 'Resident');
  assert.equal(reg.body.user.password_hash, undefined);
});

test('rule 5: 20% facility discount only for verified residents; equipment not discounted', async () => {
  const a = await call('juan', 'POST', '/reservations', booking({ equipment: [{ equipment_id: 1, quantity: 10 }] }));
  assert.equal(a.status, 201, JSON.stringify(a.body));
  first = a.body;
  assert.equal(first.facility_fee, 1200); // 3 h x 500 x 0.8
  assert.equal(first.equipment_fee, 100);
  assert.equal(first.total_due, 2300);
  const b = await call('ana', 'POST', '/reservations', booking({ start_time: '13:00', end_time: '16:00', discount_rate: 0.2 }));
  assert.equal(b.body.facility_fee, 1500);
});

test('rule 2: deadline is 3 days after booking at 17:00', () => {
  assert.equal(first.status, 'Pending Payment');
  assert.equal(first.payment_deadline, paymentDeadline(first.date_booked));
  assert.equal(paymentDeadline('2026-12-30 23:59:00'), '2027-01-02 17:00:00');
});

test('rule 1: overlaps are rejected, touching slots are allowed', async () => {
  for (const [start_time, end_time] of [['09:00', '12:00'], ['08:00', '09:30'], ['11:30', '13:00'], ['10:00', '11:00'], ['08:00', '17:00']]) {
    assert.equal((await call('pedro', 'POST', '/reservations', booking({ start_time, end_time }))).status, 409, `${start_time}-${end_time}`);
  }
  assert.equal((await call('pedro', 'POST', '/reservations', booking({ start_time: '07:00', end_time: '09:00' }))).status, 201);
  assert.equal((await call('pedro', 'POST', '/reservations', booking({ facility_id: 2 }))).status, 201);
  assert.throws(() => run(`INSERT INTO reservations (user_id,facility_id,date_booked,reservation_date,start_time,end_time,payment_deadline,hourly_rate,deposit_amount)
    VALUES (1,1,'x',?,'10:00','11:00','x',1,1)`, date), /SCHEDULE_CONFLICT/);
  assert.equal((await call('juan', 'PUT', `/reservations/${first.reservation_id}`, booking({ start_time: '13:00', end_time: '14:00' }))).status, 409);
  assert.equal((await call('juan', 'PUT', `/reservations/${first.reservation_id}`, booking({ start_time: '09:00', end_time: '12:30' }))).status, 200);
});

test('validation: lead time, hours, stock, maintenance', async () => {
  const bad = [{ reservation_date: todayPH() }, { start_time: '05:00' }, { end_time: '09:00' }, { start_time: '09:15' },
    { reservation_date: '2027-02-30' }, { facility_id: 5 }];
  for (const b of bad) assert.ok((await call('juan', 'POST', '/reservations', booking({ reservation_date: addDays(date, 1), ...b }))).status >= 400, JSON.stringify(b));
  // Chairs are shared across facilities during overlapping hours (200 total, 10 already held).
  const over = await call('pedro', 'POST', '/reservations', booking({ facility_id: 3, equipment: [{ equipment_id: 1, quantity: 191 }] }));
  assert.equal(over.status, 409);
  assert.equal((await call('pedro', 'POST', '/reservations', booking({ facility_id: 3, equipment: [{ equipment_id: 1, quantity: -1 }] }))).status, 400);
  assert.equal((await call('admin', 'PUT', '/equipment/1', { item_name: 'Monobloc Chair', total_quantity: 1, rental_rate_per_unit: 10, status: 'Available' })).status, 409);
});

test('rule 3: cash payment needs a unique, well formed OR number', async () => {
  const path = `/reservations/${first.reservation_id}/payment`;
  const due = (await call('admin', 'GET', `/reservations/${first.reservation_id}`)).body.total_due;
  assert.equal((await call('admin', 'POST', path, { or_number: '4412', cash_received: due })).status, 400);
  assert.equal((await call('admin', 'POST', path, { or_number: 'OR-2026-4412', cash_received: due - 1 })).status, 400);
  const used = get('SELECT or_number o FROM payments WHERE or_number IS NOT NULL').o;
  assert.equal((await call('admin', 'POST', path, { or_number: used, cash_received: due })).status, 409);
  const ok = await call('admin', 'POST', path, { or_number: 'OR-2026-4412', cash_received: due + 50 });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.deepEqual([ok.body.status, ok.body.payment_status, ok.body.change], ['Confirmed', 'Paid', 50]);
  assert.equal((await call('admin', 'POST', path, { or_number: 'OR-2026-4413', cash_received: due })).status, 409);
  assert.equal((await call('juan', 'POST', `/reservations/${first.reservation_id}/cancel`, {})).status, 409);
});

test('rule 2: expiry cancels unpaid bookings, blocks late payment and frees the slot', async () => {
  const slot = { reservation_date: addDays(date, 3) };
  const r = (await call('juan', 'POST', '/reservations', booking(slot))).body;
  await call('admin', 'POST', `/demo/reservations/${r.reservation_id}/make-overdue`);
  const checked = await call('admin', 'POST', '/admin/expire');
  assert.deepEqual(checked.body.cancelled, [r.reservation_id]);
  assert.equal((await call('admin', 'POST', `/reservations/${r.reservation_id}/payment`, { or_number: 'OR-2026-5000', cash_received: 99999 })).status, 409);
  assert.equal((await call('pedro', 'POST', '/reservations', booking(slot))).status, 201);
  assert.equal(get("SELECT status s FROM reservations WHERE reservation_id = 4").s, 'Confirmed');
});

test('rule 4: returns, inspection, refundable amount and refund', async () => {
  const r = (await call('maria', 'GET', '/reservations/4')).body; // seeded: confirmed, ended yesterday
  assert.equal((await call('maria', 'POST', '/inspections', { reservation_id: 4, penalty_fee: 0 })).status, 409); // returns first
  const returns = r.equipment.map((e, i) => ({ res_equip_id: e.res_equip_id, returned_quantity: e.quantity_rented - (i ? 0 : 1) }));
  assert.equal((await call('maria', 'POST', '/reservations/4/returns', { returns })).status, 200);
  assert.equal((await call('maria', 'POST', '/inspections', { reservation_id: 4, penalty_fee: 120 })).status, 400);
  const done = await call('maria', 'POST', '/inspections', { reservation_id: 4, penalty_fee: 120, damage_description: 'One missing unit.' });
  assert.equal(done.status, 201, JSON.stringify(done.body));
  assert.deepEqual([done.body.status, done.body.refundable_amount, done.body.deposit_refund_status], ['Completed', 380, 'Pending']);
  const paid = await call('admin', 'POST', `/inspections/${done.body.inspection_id}/refund`);
  assert.equal(paid.body.deposit_refund_status, 'Partially Refunded');
  assert.equal((await call('admin', 'POST', `/inspections/${done.body.inspection_id}/refund`)).status, 409);
  // Seeded future booking cannot be inspected early.
  assert.equal((await call('maria', 'POST', '/inspections', { reservation_id: 8, penalty_fee: 0 })).status, 409);
  // Penalty above the deposit forfeits it and shows the balance.
  run('UPDATE inspections SET penalty_fee = 900, damage_description = ? WHERE reservation_id = 3', 'Major damage');
  const big = (await call('admin', 'GET', '/reservations/3')).body;
  assert.deepEqual([big.refundable_amount, big.balance_due], [0, 100]);
  assert.equal((await call('admin', 'POST', `/inspections/${big.inspection_id}/refund`)).body.deposit_refund_status, 'Forfeited');
});

test('residency upload, review and private documents', async () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString('base64');
  assert.equal((await call('pedro', 'POST', '/me/residency', { data: Buffer.from('<script>').toString('base64') })).status, 400);
  assert.equal((await call('admin', 'PUT', '/users/5/verification', { status: 'Verified' })).status, 409);
  assert.equal((await call('pedro', 'POST', '/me/residency', { data: png })).body.verification_status, 'Pending');
  assert.equal((await call('ana', 'GET', '/users/5/residency')).status, 403);
  assert.equal((await call('admin', 'GET', '/users/5/residency')).status, 200);
  assert.equal((await call('admin', 'PUT', '/users/5/verification', { status: 'Verified' })).body.is_verified_resident, 1);
  assert.equal((await call('pedro', 'POST', '/reservations', booking({ reservation_date: addDays(date, 6) }))).body.discount_rate, 0.2);
});

test('CRUD, foreign keys, price snapshot and reports', async () => {
  const f = { facility_name: 'Test Room', category: 'Meeting Room', capacity: 10, hourly_rate: 100, security_deposit_rate: 100, status: 'Available' };
  const made = await call('admin', 'POST', '/facilities', f);
  assert.equal(made.status, 201);
  assert.equal((await call('admin', 'POST', '/facilities', f)).status, 409);
  assert.equal((await call('admin', 'PUT', `/facilities/${made.body.facility_id}`, { ...f, capacity: 20 })).body.capacity, 20);
  assert.equal((await call('admin', 'DELETE', `/facilities/${made.body.facility_id}`)).status, 200);
  assert.equal((await call('admin', 'DELETE', '/facilities/1')).status, 409);
  assert.equal((await call('admin', 'DELETE', '/users/1')).status, 409);
  await call('admin', 'PUT', '/facilities/1', { ...f, facility_name: 'Barangay Multipurpose Function Hall', hourly_rate: 999 });
  assert.equal((await call('admin', 'GET', `/reservations/${first.reservation_id}`)).body.hourly_rate, 500);
  const report = (await call('admin', 'GET', '/reports')).body;
  const sum = report.facilities.reduce((n, x) => n + x.facility_earnings + x.equipment_earnings, 0);
  assert.equal(sum, get("SELECT SUM(amount_paid) s FROM payments WHERE payment_status = 'Paid'").s);
  const cancelled = get("SELECT reservation_id id FROM reservations WHERE status = 'Cancelled'").id;
  assert.equal((await call('admin', 'DELETE', `/reservations/${cancelled}`)).status, 200);
  assert.deepEqual(all('PRAGMA foreign_key_check'), []);
});

test('password change', async () => {
  const change = (current_password, new_password) => call('maria', 'POST', '/me/password', { current_password, new_password });
  assert.equal((await change('wrong', 'longenough1')).status, 400);
  assert.equal((await change('demo123', 'short')).status, 400);
  assert.equal((await change('demo123', 'longenough1')).status, 200);
  assert.equal((await call(null, 'POST', '/auth/login', { email: 'maria@demo.ph', password: 'demo123' })).status, 401);
  assert.equal((await call(null, 'POST', '/auth/login', { email: 'maria@demo.ph', password: 'longenough1' })).status, 200);
});
