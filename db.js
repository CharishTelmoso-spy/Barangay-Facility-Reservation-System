// SQLite database: file barangay.db is created automatically on first start.
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(process.env.DB_FILE || path.join(__dirname, 'barangay.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS facilities (
  id        TEXT PRIMARY KEY,
  name      TEXT NOT NULL UNIQUE,
  capacity  INTEGER NOT NULL CHECK (capacity > 0),
  active    INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS reservations (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  contact      TEXT NOT NULL,
  facility_id  TEXT NOT NULL REFERENCES facilities(id),
  date         TEXT NOT NULL,            -- YYYY-MM-DD
  start_time   TEXT NOT NULL,            -- HH:MM
  end_time     TEXT NOT NULL,            -- HH:MM
  attendees    INTEGER NOT NULL DEFAULT 0,
  purpose      TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','approved','rejected','cancelled')),
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (start_time < end_time)
);
CREATE INDEX IF NOT EXISTS idx_res_slot ON reservations (facility_id, date, status);
CREATE TABLE IF NOT EXISTS audit_log (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  reservation_id TEXT NOT NULL,
  action    TEXT NOT NULL,
  at        TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// Seed facilities once
if (db.prepare('SELECT COUNT(*) c FROM facilities').get().c === 0) {
  const ins = db.prepare('INSERT INTO facilities (id,name,capacity) VALUES (?,?,?)');
  db.transaction(rows => rows.forEach(r => ins.run(...r)))([
    ['hall', 'Barangay Hall', 100], ['court', 'Covered Court', 300],
    ['multi', 'Multipurpose Hall', 150], ['daycare', 'Day Care Center', 40]
  ]);
}

// One-time import of the old data.json, if you used version 1
const old = path.join(__dirname, 'data.json');
if (fs.existsSync(old)) {
  try {
    const ins = db.prepare(`INSERT OR IGNORE INTO reservations (id,name,contact,facility_id,date,start_time,end_time,attendees,purpose,status,created_at)
      VALUES (@id,@name,@contact,@facility,@date,@start,@end,@attendees,@purpose,@status,@created)`);
    db.transaction(rows => rows.forEach(r => ins.run({ attendees: 0, ...r })))(JSON.parse(fs.readFileSync(old, 'utf8')));
    fs.renameSync(old, old + '.imported');
  } catch (e) { console.warn('Could not import data.json:', e.message); }
}

const SELECT = `SELECT r.id, r.name, r.contact, r.facility_id AS facility, r.date, r.start_time AS start,
  r.end_time AS "end", r.attendees, r.purpose, r.status, r.created_at AS created FROM reservations r`;

const q = {
  facilities: () => db.prepare('SELECT id,name,capacity FROM facilities WHERE active=1 ORDER BY name').all(),
  facility: id => db.prepare('SELECT id,name,capacity FROM facilities WHERE id=? AND active=1').get(id),
  all: () => db.prepare(SELECT + ' ORDER BY date, start_time').all(),
  get: id => db.prepare(SELECT + ' WHERE r.id=?').get(id),
  conflict: (fac, date, start, end, ignoreId = '', statuses = "('pending','approved')") =>
    db.prepare(`SELECT 1 FROM reservations WHERE facility_id=? AND date=? AND id<>? AND status IN ${statuses}
                AND start_time < ? AND ? < end_time LIMIT 1`).get(fac, date, ignoreId, end, start),
  insert: db.prepare(`INSERT INTO reservations (id,name,contact,facility_id,date,start_time,end_time,attendees,purpose)
                      VALUES (@id,@name,@contact,@facility,@date,@start,@end,@attendees,@purpose)`),
  setStatus: db.prepare("UPDATE reservations SET status=?, updated_at=datetime('now') WHERE id=?"),
  log: db.prepare('INSERT INTO audit_log (reservation_id, action) VALUES (?,?)')
};

module.exports = { db, q };
