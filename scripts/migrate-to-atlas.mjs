import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  closeDatabase, connectDatabase, countDocuments, DB_NAME, insertManyDocuments, setSequence, withTransaction,
  ROOT,
} from '../server/db.js';

const sourcePath = process.env.SQLITE_PATH || join(ROOT, 'data', 'barangay.db');
const tables = [
  ['users', 'user_id'],
  ['facilities', 'facility_id'],
  ['equipment', 'equipment_id'],
  ['reservations', 'reservation_id'],
  ['reservation_equipment', 'res_equip_id'],
  ['payments', 'payment_id'],
  ['inspections', 'inspection_id'],
];

if (!existsSync(sourcePath)) throw new Error(`SQLite database not found: ${sourcePath}`);
await connectDatabase();
const sqlite = new DatabaseSync(sourcePath, { readOnly: true });

try {
  const data = tables.map(([name, idField]) => ({
    name,
    idField,
    documents: sqlite.prepare(`SELECT * FROM ${name} ORDER BY ${idField}`).all().map((row) => ({
      ...row,
      _id: Number(row[idField]),
      [idField]: Number(row[idField]),
      ...(name === 'users' ? { email_normalized: String(row.email).trim().toLowerCase() } : {}),
    })),
  }));
  const nonEmpty = [];
  for (const { name } of data) {
    if (await countDocuments(name)) nonEmpty.push(name);
  }
  if (await countDocuments('counters')) nonEmpty.push('counters');
  if (nonEmpty.length) {
    throw new Error(`Atlas database "${DB_NAME}" is not empty (${nonEmpty.join(', ')}). Migration stopped without changing it.`);
  }

  await withTransaction(async () => {
    for (const { name, idField, documents } of data) {
      if (documents.length) await insertManyDocuments(name, documents);
      const sequence = Math.max(0, ...documents.map((doc) => doc[idField]));
      await setSequence(name, sequence);
    }
  });

  for (const { name, documents } of data) console.log(`${name}: migrated ${documents.length} record(s)`);
  console.log(`Migration completed from ${sourcePath}.`);
  console.log('Uploaded residency documents remain in the local uploads folder and must be copied with the app.');
} finally {
  sqlite.close();
  await closeDatabase();
}
