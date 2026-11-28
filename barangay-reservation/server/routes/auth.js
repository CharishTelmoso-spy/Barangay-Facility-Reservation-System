import { writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, basename } from 'node:path';
import { get, run, UPLOAD_DIR } from '../db.js';
import { hashPassword, checkPassword, createToken, publicUser, requireRole } from '../auth.js';
import { fail, text } from '../util.js';

const userById = (id) => publicUser(get('SELECT * FROM users WHERE user_id = ?', id));
const TYPES = [
  { mime: 'image/png', ext: 'png', magic: [0x89, 0x50, 0x4e, 0x47] },
  { mime: 'image/jpeg', ext: 'jpg', magic: [0xff, 0xd8, 0xff] },
  { mime: 'application/pdf', ext: 'pdf', magic: [0x25, 0x50, 0x44, 0x46] },
];

export function newUser(body, role) {
  const email = text(body.email, 'Email', 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail(400, 'Enter a valid email address.');
  if (String(body.password ?? '').length < 6) throw fail(400, 'Password needs at least 6 characters.');
  if (get('SELECT 1 FROM users WHERE email = ?', email)) throw fail(409, 'That email is already registered.');
  const { lastInsertRowid } = run('INSERT INTO users (first_name,last_name,email,password_hash,role) VALUES (?,?,?,?,?)',
    text(body.first_name, 'First name', 60), text(body.last_name, 'Last name', 60), email,
    hashPassword(String(body.password)), role);
  return userById(Number(lastInsertRowid));
}

export default function authRoutes(app) {
  app.post('/api/auth/login', (req, res) => {
    const user = get('SELECT * FROM users WHERE email = ?', String(req.body.email ?? '').trim());
    if (!user || !checkPassword(String(req.body.password ?? ''), user.password_hash)) {
      throw fail(401, 'Wrong email or password.');
    }
    res.json({ token: createToken(user.user_id), user: publicUser(user) });
  });

  // Self-registration always creates a Resident; the role is never taken from the request.
  app.post('/api/auth/register', (req, res) => {
    const user = newUser(req.body, 'Resident');
    res.status(201).json({ token: createToken(user.user_id), user });
  });

  app.get('/api/me', requireRole(), (req, res) => res.json(req.user));

  app.post('/api/me/password', requireRole(), (req, res) => {
    const { password_hash } = get('SELECT password_hash FROM users WHERE user_id = ?', req.user.user_id);
    if (!checkPassword(String(req.body.current_password ?? ''), password_hash)) throw fail(400, 'Current password is wrong.');
    const next = String(req.body.new_password ?? '');
    if (next.length < 8) throw fail(400, 'New password needs at least 8 characters.');
    run('UPDATE users SET password_hash = ? WHERE user_id = ?', hashPassword(next), req.user.user_id);
    res.json({ ok: true });
  });

  app.post('/api/me/residency', requireRole('Resident'), (req, res) => {
    const bytes = Buffer.from(String(req.body.data ?? ''), 'base64');
    if (!bytes.length) throw fail(400, 'Choose a file to upload.');
    if (bytes.length > 3 * 1024 * 1024) throw fail(400, 'File must be 3 MB or smaller.');
    const type = TYPES.find((t) => t.magic.every((b, i) => bytes[i] === b));
    if (!type) throw fail(400, 'Only PNG, JPG, or PDF files are accepted.');
    const name = `proof-${req.user.user_id}-${randomBytes(8).toString('hex')}.${type.ext}`;
    writeFileSync(join(UPLOAD_DIR, name), bytes);
    run(`UPDATE users SET residency_doc_url = ?, verification_status = 'Pending', is_verified_resident = 0
      WHERE user_id = ?`, name, req.user.user_id);
    res.json(userById(req.user.user_id));
  });

  // Documents are private: only the owner or an admin can open them.
  app.get('/api/users/:id/residency', requireRole('Resident', 'Admin'), (req, res) => {
    const id = Number(req.params.id);
    if (req.user.role !== 'Admin' && req.user.user_id !== id) throw fail(403, 'Not allowed.');
    const file = get('SELECT residency_doc_url f FROM users WHERE user_id = ?', id)?.f;
    const path = file && join(UPLOAD_DIR, basename(file));
    if (!path || !existsSync(path)) throw fail(404, 'No document on file.');
    const type = TYPES.find((t) => path.endsWith(t.ext));
    res.sendFile(path, { headers: { 'Content-Type': type.mime } });
  });
}
