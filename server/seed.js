import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { countDocuments, findOne, insertDocument, nextId, UPLOAD_DIR, withTransaction, closeDatabase, connectDatabase } from './db.js';
import { hashPassword } from './auth.js';
import { todayPH, addDays, paymentDeadline, nowPH } from './time.js';

const isCli = process.argv[1] === fileURLToPath(import.meta.url);
export const FIRST_ADMIN = {
  email: process.env.INITIAL_ADMIN_EMAIL || 'admin@barangay.ph',
  password: process.env.INITIAL_ADMIN_PASSWORD || 'ChangeMe123',
};
export const DEMO_PASSWORD = 'demo123';

/** Initializes an empty Atlas database; sample records are only added to an empty database. */
export async function seed({ sample = false } = {}) {
  if (await findOne('users')) return false;
  if (sample) {
    const names = ['facilities', 'equipment', 'reservations', 'reservation_equipment', 'payments', 'inspections', 'counters'];
    const existing = await Promise.all(names.map((name) => countDocuments(name)));
    if (existing.some(Boolean)) return false;
  }
  if (!sample) {
    if (process.env.NODE_ENV === 'production' && !process.env.INITIAL_ADMIN_PASSWORD) {
      throw new Error('INITIAL_ADMIN_PASSWORD is required to initialize an empty production database.');
    }
    if (process.env.NODE_ENV === 'production' && FIRST_ADMIN.password.length < 12) {
      throw new Error('INITIAL_ADMIN_PASSWORD must be at least 12 characters in production.');
    }
    const user_id = await nextId('users');
    await insertDocument('users', 'user_id', {
      user_id, first_name: 'Barangay', last_name: 'Admin', email: FIRST_ADMIN.email,
      email_normalized: FIRST_ADMIN.email.toLowerCase(),
      password_hash: hashPassword(FIRST_ADMIN.password), role: 'Admin',
      is_verified_resident: 0, residency_doc_url: null, verification_status: 'Pending',
      created_at: nowPH(),
    });
    return true;
  }

  const today = todayPH();
  const day = (offset) => addDays(today, offset);
  const at = (offset, time = '09:00:00') => `${day(offset)} ${time}`;
  writeFileSync(join(UPLOAD_DIR, 'sample-proof.png'), Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  ));

  await withTransaction(async () => {
    const users = [
      ['Juan', 'Dela Cruz', 'juan@demo.ph', 1, 'sample-proof.png', 'Verified', -90],
      ['Maria', 'Santos', 'maria@demo.ph', 0, null, 'Pending', -200],
      ['Barangay', 'Admin', 'admin@demo.ph', 0, null, 'Pending', -200],
      ['Ana', 'Reyes', 'ana@demo.ph', 0, 'sample-proof.png', 'Pending', -5],
      ['Pedro', 'Bautista', 'pedro@demo.ph', 0, null, 'Pending', -20],
    ];
    for (const [first_name, last_name, email, is_verified_resident, residency_doc_url, verification_status, created] of users) {
      const user_id = await nextId('users');
      await insertDocument('users', 'user_id', {
        user_id, first_name, last_name, email, email_normalized: email.toLowerCase(),
        password_hash: hashPassword(DEMO_PASSWORD),
        role: email === 'maria@demo.ph' ? 'Staff' : email === 'admin@demo.ph' ? 'Admin' : 'Resident',
        is_verified_resident, residency_doc_url, verification_status, created_at: at(created),
      });
    }

    const facilityRows = [
      ['Barangay Multipurpose Function Hall', 'Function Hall', 150, 500, 1000, 'Available'],
      ['Covered Basketball Court', 'Sports', 300, 300, 500, 'Available'],
      ['Barangay Conference Room', 'Meeting Room', 30, 200, 500, 'Available'],
      ['Barangay Plaza Open Grounds', 'Outdoor', 500, 250, 800, 'Available'],
      ['Senior Citizens Activity Center', 'Community Center', 60, 150, 300, 'Maintenance'],
    ];
    for (const [facility_name, category, capacity, hourly_rate, security_deposit_rate, status] of facilityRows) {
      const facility_id = await nextId('facilities');
      await insertDocument('facilities', 'facility_id', {
        facility_id, facility_name, category, capacity, hourly_rate, security_deposit_rate, status,
      });
    }

    const equipmentRows = [
      ['Monobloc Chair', 200, 10, 'Available'],
      ['Folding Table', 40, 50, 'Available'],
      ['Sound System Set', 3, 500, 'Available'],
      ['Canopy Tent', 8, 350, 'Available'],
      ['Industrial Electric Fan', 12, 75, 'Available'],
      ['LCD Projector', 2, 300, 'Maintenance'],
    ];
    for (const [item_name, total_quantity, rental_rate_per_unit, status] of equipmentRows) {
      const equipment_id = await nextId('equipment');
      await insertDocument('equipment', 'equipment_id', {
        equipment_id, item_name, total_quantity, rental_rate_per_unit, status,
      });
    }

    let receipt = 482;
    const booking = async ({ user_id, facility_id, offset, start, end, status, booked, items = [], penalty = 0, notes = '', refunded, reason }) => {
      const facility = await findOne('facilities', { facility_id });
      const user = await findOne('users', { user_id });
      const discount_rate = user.is_verified_resident ? 0.2 : 0;
      const date_booked = booked === 0 ? nowPH() : at(booked);
      const reservation_id = await nextId('reservations');
      await insertDocument('reservations', 'reservation_id', {
        reservation_id, user_id, facility_id, date_booked, reservation_date: day(offset),
        start_time: start, end_time: end, payment_deadline: paymentDeadline(date_booked),
        status, created_at: date_booked, hourly_rate: facility.hourly_rate,
        discount_rate, deposit_amount: facility.security_deposit_rate, cancel_reason: reason ?? null,
      });
      let equipmentFee = 0;
      for (const [equipment_id, quantity_rented] of items) {
        const equipment = await findOne('equipment', { equipment_id });
        const subtotal = quantity_rented * equipment.rental_rate_per_unit;
        equipmentFee += subtotal;
        const res_equip_id = await nextId('reservation_equipment');
        await insertDocument('reservation_equipment', 'res_equip_id', {
          res_equip_id, reservation_id, equipment_id, quantity_rented,
          unit_price: equipment.rental_rate_per_unit, subtotal,
          returned_quantity: status === 'Completed' ? quantity_rented : null,
          returned_at: status === 'Completed' ? at(offset, `${end}:00`) : null,
        });
      }
      const payment_id = await nextId('payments');
      const payment = {
        payment_id, reservation_id, or_number: null, amount_paid: 0,
        security_deposit_amount: facility.security_deposit_rate,
        payment_type: 'Cash (In-Person)', payment_status: 'Pending', payment_date: null,
      };
      if (status === 'Confirmed' || status === 'Completed') {
        const hours = (Date.parse(`2000-01-01T${end}`) - Date.parse(`2000-01-01T${start}`)) / 3600e3;
        payment.or_number = `OR No. ${day(booked).slice(0, 4)}-${String(receipt++).padStart(5, '0')}`;
        payment.amount_paid = Math.round((hours * facility.hourly_rate * (1 - discount_rate) + equipmentFee) * 100) / 100;
        payment.payment_status = 'Paid';
        payment.payment_date = at(booked, '14:00:00');
      }
      await insertDocument('payments', 'payment_id', payment);

      if (status === 'Completed') {
        const inspection_id = await nextId('inspections');
        await insertDocument('inspections', 'inspection_id', {
          inspection_id, reservation_id, inspected_by: 2, inspection_date: at(offset, '22:30:00'),
          damage_description: notes, penalty_fee: penalty,
          deposit_refund_status: refunded ?? 'Pending',
          refunded_at: refunded ? at(Math.min(offset + 1, -1), '10:00:00') : null,
        });
      }
    };

    await booking({ user_id: 1, facility_id: 1, offset: -30, start: '13:00', end: '18:00', status: 'Completed', booked: -40,
      items: [[1, 80], [2, 10], [3, 1]], refunded: 'Fully Refunded' });
    await booking({ user_id: 4, facility_id: 2, offset: -14, start: '08:00', end: '12:00', status: 'Completed', booked: -22,
      items: [[5, 4]], penalty: 150, notes: 'One electric fan returned with a broken blade guard.', refunded: 'Partially Refunded' });
    await booking({ user_id: 5, facility_id: 4, offset: -3, start: '15:00', end: '20:00', status: 'Completed', booked: -12,
      items: [[4, 3], [1, 50]], penalty: 250, notes: 'Torn canvas on one canopy tent.' });
    await booking({ user_id: 1, facility_id: 3, offset: -1, start: '09:00', end: '12:00', status: 'Confirmed', booked: -8,
      items: [[1, 20], [2, 4]] });
    await booking({ user_id: 4, facility_id: 2, offset: 0, start: '16:00', end: '19:00', status: 'Confirmed', booked: -6,
      items: [[3, 1]] });
    await booking({ user_id: 1, facility_id: 1, offset: 7, start: '09:00', end: '14:00', status: 'Pending Payment', booked: 0,
      items: [[1, 100], [2, 12]] });
    await booking({ user_id: 5, facility_id: 4, offset: 10, start: '07:00', end: '11:00', status: 'Pending Payment', booked: -1,
      items: [[4, 2]] });
    await booking({ user_id: 1, facility_id: 2, offset: 12, start: '17:00', end: '20:00', status: 'Confirmed', booked: -2 });
    await booking({ user_id: 4, facility_id: 1, offset: 5, start: '13:00', end: '17:00', status: 'Cancelled', booked: -9,
      reason: 'Auto-cancelled: unpaid by the payment deadline.' });
  });
  return true;
}

if (isCli) {
  await connectDatabase();
  try {
    const sample = process.argv.includes('--sample');
    if (!await seed({ sample })) console.log('Database already has data. Nothing changed.');
    else if (sample) console.log(`Sample data loaded. Password for all demo accounts: ${DEMO_PASSWORD}`);
    else console.log(`Empty database ready. Log in as ${FIRST_ADMIN.email} / ${FIRST_ADMIN.password}, then change the password.`);
  } finally {
    await closeDatabase();
  }
}
