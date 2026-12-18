import { test } from 'node:test';
import { MongoClient } from 'mongodb';

const uri = process.env.MONGODB_TEST_URI;
const databaseName = process.env.MONGODB_TEST_DB || `barangay_test_${process.pid}_${Date.now()}`;

if (!uri) {
  test('Atlas API integration (set MONGODB_TEST_URI to run)', { skip: true }, () => {});
} else {
  if (!databaseName.startsWith('barangay_test_')) {
    throw new Error('MONGODB_TEST_DB must start with "barangay_test_". Tests erase this database.');
  }
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = databaseName;
  process.env.DEMO_MODE = 'true';
  process.env.UPLOAD_STORAGE = 'atlas';

  const { createApp } = await import('../server/app.js');
  const { closeDatabase, connectDatabase } = await import('../server/db.js');
  const { seed } = await import('../server/seed.js');
  const { addDays, todayPH } = await import('../server/time.js');

  test('Atlas API preserves reservation behavior', async (t) => {
    const probe = new MongoClient(uri);
    await probe.connect();
    const existing = await probe.db(databaseName).listCollections().toArray();
    if (existing.length) {
      await probe.close();
      throw new Error(`Refusing to erase non-empty test database "${databaseName}". Use a new barangay_test_ database name.`);
    }
    await probe.close();

    let server;
    try {
      await connectDatabase();
      await seed({ sample: true });
      server = createApp({ demo: true }).listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const base = `http://localhost:${server.address().port}/api`;
      const tokens = {};
      const call = async (who, method, path, body) => {
        const response = await fetch(base + path, {
          method,
          body: body && JSON.stringify(body),
          headers: { 'Content-Type': 'application/json', ...(who && { Authorization: `Bearer ${tokens[who]}` }) },
        });
        return { status: response.status, body: await response.json() };
      };

      for (const name of ['juan', 'maria', 'admin', 'ana', 'pedro']) {
        const login = await call(null, 'POST', '/auth/login', { email: `${name}@demo.ph`, password: 'demo123' });
        tokens[name] = login.body.token;
        if (!tokens[name]) throw new Error(`Could not log in test account ${name}.`);
      }

      await t.test('residency proofs upload to and download from Atlas GridFS', async () => {
        const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
        const uploaded = await call('ana', 'POST', '/me/residency', { data: image.toString('base64') });
        assertStatus(uploaded, 200);
        const response = await fetch(`${base}/users/${uploaded.body.user_id}/residency`, {
          headers: { Authorization: `Bearer ${tokens.admin}` },
        });
        if (response.status !== 200) throw new Error(`Expected proof download HTTP 200, got ${response.status}.`);
        const downloaded = Buffer.from(await response.arrayBuffer());
        if (!downloaded.equals(image)) throw new Error('Downloaded proof did not match the uploaded image.');
      });

      await t.test('residency verification requires proof and approves uploaded proof', async () => {
        const missingProof = await call('admin', 'PUT', '/users/5/verification', { status: 'Verified' });
        assertStatus(missingProof, 409);
        if (!missingProof.body.error.includes('resident to upload')) {
          throw new Error(`Unexpected missing-proof message: ${missingProof.body.error}`);
        }

        const approved = await call('admin', 'PUT', '/users/4/verification', { status: 'Verified' });
        assertStatus(approved, 200);
        if (approved.body.verification_status !== 'Verified' || approved.body.is_verified_resident !== 1) {
          throw new Error('Uploaded residency proof was not approved.');
        }
      });

      await t.test('authentication and resident-only listing', async () => {
        assertStatus(await call(null, 'GET', '/reservations'), 401);
        const rows = await call('juan', 'GET', '/reservations');
        assertStatus(rows, 200);
        if (!rows.body.length || rows.body.some((r) => r.user_id !== 1)) throw new Error('Residents must only see their own reservations.');
      });

      const date = addDays(todayPH(), 20);
      const booking = (extra = {}) => ({
        facility_id: 1, reservation_date: date, start_time: '09:00', end_time: '12:00', equipment: [], ...extra,
      });

      await t.test('resident bookings allow today and keep the 365-day window', async () => {
        assertStatus(await call('juan', 'POST', '/reservations', booking({
          reservation_date: todayPH(), start_time: '05:00', end_time: '06:00',
        })), 201);
        assertStatus(await call('juan', 'POST', '/reservations', booking({
          reservation_date: addDays(todayPH(), -1),
        })), 400);
        assertStatus(await call('juan', 'POST', '/reservations', booking({
          reservation_date: addDays(todayPH(), 366),
        })), 400);
      });

      await t.test('resident booking time window accepts 5 AM through 10 PM', async () => {
        const early = await call('juan', 'POST', '/reservations', booking({
          reservation_date: addDays(todayPH(), 40), start_time: '05:00', end_time: '06:00',
        }));
        assertStatus(early, 201);

        const late = await call('juan', 'POST', '/reservations', booking({
          facility_id: 2, reservation_date: addDays(todayPH(), 41), start_time: '21:00', end_time: '22:00',
        }));
        assertStatus(late, 201);

        assertStatus(await call('juan', 'POST', '/reservations', booking({
          reservation_date: addDays(todayPH(), 42), start_time: '04:30', end_time: '05:30',
        })), 400);
        assertStatus(await call('juan', 'POST', '/reservations', booking({
          reservation_date: addDays(todayPH(), 43), start_time: '21:30', end_time: '22:30',
        })), 400);
        assertStatus(await call('juan', 'POST', '/reservations', booking({
          reservation_date: addDays(todayPH(), 44), start_time: '05:00', end_time: '05:30',
        })), 400);
      });

      await t.test('maintenance facilities cannot be reserved', async () => {
        assertStatus(await call('juan', 'POST', '/reservations', booking({
          facility_id: 5, reservation_date: addDays(todayPH(), 45),
        })), 409);
      });

      await t.test('reservation totals, conflicts, and payment', async () => {
        assertStatus(await call('juan', 'POST', '/reservations', booking({ payment_type: 'PayPal (Online)' })), 400);
        const availabilityPath = `/availability?facility_id=1&date=${date}&start=09:00&end=12:00`;
        const before = await call('juan', 'GET', availabilityPath);
        assertStatus(before, 200);
        if (before.body.equipment[1] !== 200) throw new Error('Unexpected equipment availability before booking.');

        const created = await call('juan', 'POST', '/reservations', booking({ equipment: [{ equipment_id: 1, quantity: 10 }] }));
        assertStatus(created, 201);
        if (created.body.payment_type !== 'Cash (In-Person)') throw new Error('New reservations must use manual cash payment.');
        if (created.body.facility_fee !== 1200 || created.body.total_due !== 2300) {
          throw new Error(`Unexpected reservation totals: ${JSON.stringify(created.body)}`);
        }
        const held = await call('juan', 'GET', availabilityPath);
        assertStatus(held, 200);
        if (held.body.equipment[1] !== 190) throw new Error('Pending reservations must immediately hold equipment for the selected time.');
        const differentTime = await call('juan', 'GET', `/availability?facility_id=1&date=${date}&start=12:00&end=15:00`);
        assertStatus(differentTime, 200);
        if (differentTime.body.equipment[1] !== 200) throw new Error('Equipment should remain available outside the booked time.');
        assertStatus(await call('pedro', 'POST', '/reservations', booking()), 409);

        assertStatus(await call('admin', 'POST', `/reservations/${created.body.reservation_id}/payment`, {
          or_number: 'OR-2026-0001', cash_received: created.body.total_due,
        }), 400);
        assertStatus(await call('admin', 'POST', `/reservations/${created.body.reservation_id}/payment`, {
          or_number: 'NO-2026-0001', cash_received: created.body.total_due,
        }), 400);
        assertStatus(await call('admin', 'POST', `/reservations/${created.body.reservation_id}/payment`, {
          or_number: 'NO. 2026-0007', cash_received: created.body.total_due,
        }), 400);
        assertStatus(await call('admin', 'POST', `/reservations/${created.body.reservation_id}/payment`, {
          or_number: 'OR No. 2026-0001', cash_received: created.body.total_due,
        }), 400);
        assertStatus(await call('admin', 'POST', `/reservations/${created.body.reservation_id}/payment`, {
          or_number: 'No. 2026-0001', cash_received: created.body.total_due,
        }), 409);
        const payment = await call('admin', 'POST', `/reservations/${created.body.reservation_id}/payment`, {
          or_number: 'No. 2026-0007', cash_received: created.body.total_due,
        });
        assertStatus(payment, 200);
        if (payment.body.status !== 'Confirmed' || payment.body.payment_status !== 'Paid') {
          throw new Error('Payment did not confirm the reservation.');
        }
        const confirmed = await call('juan', 'GET', availabilityPath);
        assertStatus(confirmed, 200);
        if (confirmed.body.equipment[1] !== 190) throw new Error('Confirmed reservations must continue holding equipment for the selected time.');
      });

      await t.test('overdue reservation is cancelled when the resident checks the list', async () => {
        const slot = booking({ facility_id: 2, reservation_date: addDays(date, 1) });
        const created = await call('juan', 'POST', '/reservations', slot);
        assertStatus(created, 201);
        assertStatus(await call('admin', 'POST', `/demo/reservations/${created.body.reservation_id}/make-overdue`), 200);
        const rows = await call('juan', 'GET', '/reservations');
        assertStatus(rows, 200);
        const expired = rows.body.find((r) => r.reservation_id === created.body.reservation_id);
        if (expired?.status !== 'Cancelled' || !expired.cancel_reason?.startsWith('Auto-cancelled')) {
          throw new Error('The overdue unpaid reservation was not auto-cancelled.');
        }
        assertStatus(await call('admin', 'POST', `/reservations/${created.body.reservation_id}/payment`, {
          or_number: 'No. 2026-0008', cash_received: 10000,
        }), 409);
      });

      await t.test('admin reports return MongoDB-backed aggregates', async () => {
        const report = await call('admin', 'GET', '/reports');
        assertStatus(report, 200);
        if (!Array.isArray(report.body.facilities) || !Array.isArray(report.body.equipment)
          || typeof report.body.deposits?.held !== 'number') {
          throw new Error('Report response shape changed.');
        }
      });
    } finally {
      if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      await closeDatabase();
      const cleanup = new MongoClient(uri);
      try {
        await cleanup.connect();
        await cleanup.db(databaseName).dropDatabase();
      } finally {
        await cleanup.close();
      }
    }
  });
}

function assertStatus(response, expected) {
  if (response.status !== expected) {
    throw new Error(`Expected HTTP ${expected}, got ${response.status}: ${JSON.stringify(response.body)}`);
  }
}
