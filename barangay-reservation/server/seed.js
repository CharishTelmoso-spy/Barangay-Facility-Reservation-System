import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const isCli = process.argv[1] === fileURLToPath(import.meta.url);
if (isCli && process.argv.includes('--reset')) {
  const { dirname, join } = await import('node:path');
  const path = process.env.DB_PATH || join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'barangay.db');
  for (const suffix of ['', '-wal', '-shm']) rmSync(path + suffix, { force: true });
}
const { db, get, run, tx, UPLOAD_DIR } = await import('./db.js');
const { hashPassword } = await import('./auth.js');
const { todayPH, addDays, paymentDeadline, nowPH } = await import('./time.js');
const { writeFileSync } = await import('node:fs');
const { join } = await import('node:path');

export const FIRST_ADMIN = { email: 'admin@barangay.ph', password: 'ChangeMe123' };
export const DEMO_PASSWORD = 'demo123';

/**
 * Prepares an empty database. By default it only creates the first Admin account.
 * With sample = true it loads demo records, dated relative to today.
 */
export function seed({ sample = false } = {}) {
  if (get('SELECT 1 FROM users LIMIT 1')) return false;
  if (!sample) {
    run(`INSERT INTO users (first_name,last_name,email,password_hash,role) VALUES ('Barangay','Admin',?,?,'Admin')`,
      FIRST_ADMIN.email, hashPassword(FIRST_ADMIN.password));
    return true;
  }
  const today = todayPH();
  const day = (n) => addDays(today, n);
  const at = (n, time = '09:00:00') => `${day(n)} ${time}`;
  // 1x1 PNG used as a placeholder residency document.
  writeFileSync(join(UPLOAD_DIR, 'sample-proof.png'), Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));

  tx(() => {
    const user = db.prepare(`INSERT INTO users (first_name,last_name,email,password_hash,role,
      is_verified_resident,residency_doc_url,verification_status,created_at) VALUES (?,?,?,?,?,?,?,?,?)`);
    const pw = () => hashPassword(DEMO_PASSWORD);
    user.run('Juan', 'Dela Cruz', 'juan@demo.ph', pw(), 'Resident', 1, 'sample-proof.png', 'Verified', at(-90));
    user.run('Maria', 'Santos', 'maria@demo.ph', pw(), 'Staff', 0, null, 'Pending', at(-200));
    user.run('Barangay', 'Admin', 'admin@demo.ph', pw(), 'Admin', 0, null, 'Pending', at(-200));
    user.run('Ana', 'Reyes', 'ana@demo.ph', pw(), 'Resident', 0, 'sample-proof.png', 'Pending', at(-5));
    user.run('Pedro', 'Bautista', 'pedro@demo.ph', pw(), 'Resident', 0, null, 'Pending', at(-20));

    const fac = db.prepare(`INSERT INTO facilities (facility_name,category,capacity,hourly_rate,security_deposit_rate,status)
      VALUES (?,?,?,?,?,?)`);
    fac.run('Barangay Multipurpose Function Hall', 'Function Hall', 150, 500, 1000, 'Available');
    fac.run('Covered Basketball Court', 'Sports', 300, 300, 500, 'Available');
    fac.run('Barangay Conference Room', 'Meeting Room', 30, 200, 500, 'Available');
    fac.run('Barangay Plaza Open Grounds', 'Outdoor', 500, 250, 800, 'Available');
    fac.run('Senior Citizens Activity Center', 'Community Center', 60, 150, 300, 'Maintenance');

    const eq = db.prepare('INSERT INTO equipment (item_name,total_quantity,rental_rate_per_unit,status) VALUES (?,?,?,?)');
    eq.run('Monobloc Chair', 200, 10, 'Available');
    eq.run('Folding Table', 40, 50, 'Available');
    eq.run('Sound System Set', 3, 500, 'Available');
    eq.run('Canopy Tent', 8, 350, 'Available');
    eq.run('Industrial Electric Fan', 12, 75, 'Available');
    eq.run('LCD Projector', 2, 300, 'Maintenance');

    let orNo = 4401;
    function booking({ user: u, facility, offset, start, end, status, booked, items = [], penalty, notes = '', refunded, reason }) {
      const f = get('SELECT * FROM facilities WHERE facility_id = ?', facility);
      const discount = get('SELECT is_verified_resident v FROM users WHERE user_id = ?', u).v ? 0.2 : 0;
      const dateBooked = booked === 0 ? nowPH() : at(booked);
      const id = Number(run(`INSERT INTO reservations (user_id,facility_id,date_booked,reservation_date,start_time,end_time,
          payment_deadline,status,created_at,hourly_rate,discount_rate,deposit_amount,cancel_reason)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, u, facility, dateBooked, day(offset), start, end, paymentDeadline(dateBooked),
        status, dateBooked, f.hourly_rate, discount, f.security_deposit_rate, reason ?? null).lastInsertRowid);
      for (const [equipmentId, qty] of items) {
        const price = get('SELECT rental_rate_per_unit p FROM equipment WHERE equipment_id = ?', equipmentId).p;
        run(`INSERT INTO reservation_equipment (reservation_id,equipment_id,quantity_rented,unit_price,subtotal,returned_quantity,returned_at)
          VALUES (?,?,?,?,?,?,?)`, id, equipmentId, qty, price, qty * price,
          status === 'Completed' ? qty : null, status === 'Completed' ? at(offset, `${end}:00`) : null);
      }
      run('INSERT INTO payments (reservation_id,security_deposit_amount) VALUES (?,?)', id, f.security_deposit_rate);
      if (status === 'Confirmed' || status === 'Completed') {
        const total = get('SELECT rental_total t FROM v_reservation_summary WHERE reservation_id = ?', id).t;
        run(`UPDATE payments SET or_number = ?, amount_paid = ?, payment_status = 'Paid', payment_date = ? WHERE reservation_id = ?`,
          `OR-${day(booked).slice(0, 4)}-${orNo++}`, total, at(booked, '14:00:00'), id);
      }
      if (status === 'Completed') {
        run(`INSERT INTO inspections (reservation_id,inspected_by,inspection_date,damage_description,penalty_fee,deposit_refund_status,refunded_at)
          VALUES (?,2,?,?,?,?,?)`, id, at(offset, '22:30:00'), notes, penalty ?? 0, refunded ?? 'Pending',
          refunded ? at(Math.min(offset + 1, -1), '10:00:00') : null);
      }
    }
    booking({ user: 1, facility: 1, offset: -30, start: '13:00', end: '18:00', status: 'Completed', booked: -40,
      items: [[1, 80], [2, 10], [3, 1]], refunded: 'Fully Refunded' });
    booking({ user: 4, facility: 2, offset: -14, start: '08:00', end: '12:00', status: 'Completed', booked: -22,
      items: [[5, 4]], penalty: 150, notes: 'One electric fan returned with a broken blade guard.', refunded: 'Partially Refunded' });
    booking({ user: 5, facility: 4, offset: -3, start: '15:00', end: '20:00', status: 'Completed', booked: -12,
      items: [[4, 3], [1, 50]], penalty: 250, notes: 'Torn canvas on one canopy tent.' });
    booking({ user: 1, facility: 3, offset: -1, start: '09:00', end: '12:00', status: 'Confirmed', booked: -8, items: [[1, 20], [2, 4]] });
    booking({ user: 4, facility: 2, offset: 0, start: '16:00', end: '19:00', status: 'Confirmed', booked: -6, items: [[3, 1]] });
    booking({ user: 1, facility: 1, offset: 7, start: '09:00', end: '14:00', status: 'Pending Payment', booked: 0, items: [[1, 100], [2, 12]] });
    booking({ user: 5, facility: 4, offset: 10, start: '07:00', end: '11:00', status: 'Pending Payment', booked: -1, items: [[4, 2]] });
    booking({ user: 1, facility: 2, offset: 12, start: '17:00', end: '20:00', status: 'Confirmed', booked: -2 });
    booking({ user: 4, facility: 1, offset: 5, start: '13:00', end: '17:00', status: 'Cancelled', booked: -9,
      reason: 'Auto-cancelled: unpaid by the payment deadline.' });
  });
  return true;
}

if (isCli) {
  const sample = process.argv.includes('--sample');
  if (!seed({ sample })) console.log('Database already has data. Nothing changed.');
  else if (sample) console.log(`Sample data loaded. Password for all demo accounts: ${DEMO_PASSWORD}`);
  else console.log(`Empty database ready. Log in as ${FIRST_ADMIN.email} / ${FIRST_ADMIN.password}, then change the password.`);
}
