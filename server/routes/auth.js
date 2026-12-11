import { writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, basename } from 'node:path';
import {
  findOne, insertDocument, nextId, updateOne, UPLOAD_DIR, UPLOAD_STORAGE,
  storeProof, readProof, deleteProof,
} from '../db.js';
import { hashPassword, checkPassword, createToken, publicUser, requireRole } from '../auth.js';
import { asyncRoute, fail, text } from '../util.js';

const userById = async (id) => publicUser(await findOne('users', { user_id: id }));
const TYPES = [
  { mime: 'image/png', ext: 'png', magic: [0x89, 0x50, 0x4e, 0x47] },
  { mime: 'image/jpeg', ext: 'jpg', magic: [0xff, 0xd8, 0xff] },
  { mime: 'application/pdf', ext: 'pdf', magic: [0x25, 0x50, 0x44, 0x46] },
];

export async function newUser(body, role) {
  const email = text(body.email, 'Email', 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail(400, 'Enter a valid email address.');
  if (String(body.password ?? '').length < 6) throw fail(400, 'Password needs at least 6 characters.');
  if (await findOne('users', { email_normalized: email })) throw fail(409, 'That email is already registered.');
  const user_id = await nextId('users');
  try {
    await insertDocument('users', 'user_id', {
      user_id,
      first_name: text(body.first_name, 'First name', 60),
      last_name: text(body.last_name, 'Last name', 60),
      email,
      email_normalized: email,
      password_hash: hashPassword(String(body.password)),
      role,
      is_verified_resident: 0,
      residency_doc_url: null,
      verification_status: 'Pending',
      created_at: new Date().toISOString(),
    });
  } catch (error) {
    if (error.code === 11000) throw fail(409, 'That email is already registered.');
    throw error;
  }
  return userById(user_id);
}

export default function authRoutes(app) {
  app.post('/api/auth/login', asyncRoute(async (req, res) => {
    const user = await findOne('users', { email_normalized: String(req.body.email ?? '').trim().toLowerCase() });
    if (!user || !checkPassword(String(req.body.password ?? ''), user.password_hash)) {
      throw fail(401, 'Wrong email or password.');
    }
    res.json({ token: createToken(user.user_id), user: publicUser(user) });
  }));

  app.post('/api/auth/register', asyncRoute(async (req, res) => {
    const user = await newUser(req.body, 'Resident');
    res.status(201).json({ token: createToken(user.user_id), user });
  }));

  app.get('/api/me', requireRole(), (req, res) => res.json(req.user));

  app.post('/api/me/password', requireRole(), asyncRoute(async (req, res) => {
    const user = await findOne('users', { user_id: req.user.user_id });
    if (!checkPassword(String(req.body.current_password ?? ''), user.password_hash)) throw fail(400, 'Current password is wrong.');
    const next = String(req.body.new_password ?? '');
    if (next.length < 8) throw fail(400, 'New password needs at least 8 characters.');
    await updateOne('users', { user_id: req.user.user_id }, { $set: { password_hash: hashPassword(next) } });
    res.json({ ok: true });
  }));

  app.post('/api/me/residency', requireRole('Resident'), asyncRoute(async (req, res) => {
    const bytes = Buffer.from(String(req.body.data ?? ''), 'base64');
    if (!bytes.length) throw fail(400, 'Choose a file to upload.');
    if (bytes.length > 3 * 1024 * 1024) throw fail(400, 'File must be 3 MB or smaller.');
    const type = TYPES.find((t) => t.magic.every((b, i) => bytes[i] === b));
    if (!type) throw fail(400, 'Only PNG, JPG, or PDF files are accepted.');
    const filename = `proof-${req.user.user_id}-${randomBytes(8).toString('hex')}.${type.ext}`;
    const previous = await findOne('users', { user_id: req.user.user_id });
    const documentId = UPLOAD_STORAGE === 'atlas'
      ? await storeProof(bytes, filename, type.mime)
      : filename;
    if (UPLOAD_STORAGE === 'local') writeFileSync(join(UPLOAD_DIR, filename), bytes);
    const result = await updateOne('users', { user_id: req.user.user_id }, { $set: {
      residency_doc_url: documentId,
      residency_doc_storage: UPLOAD_STORAGE,
      verification_status: 'Pending',
      is_verified_resident: 0,
    } });
    if (!result.matchedCount) {
      if (UPLOAD_STORAGE === 'atlas') await deleteProof(documentId);
      throw fail(404, 'Resident account not found.');
    }
    if (previous?.residency_doc_storage === 'atlas' && previous.residency_doc_url !== documentId) {
      await deleteProof(previous.residency_doc_url);
    }
    res.json(await userById(req.user.user_id));
  }));

  app.get('/api/users/:id/residency', requireRole('Resident', 'Admin'), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    if (req.user.role !== 'Admin' && req.user.user_id !== id) throw fail(403, 'Not allowed.');
    const user = await findOne('users', { user_id: id });
    if (user?.residency_doc_storage === 'atlas') {
      const proof = user.residency_doc_url && await readProof(user.residency_doc_url);
      if (!proof) throw fail(404, 'No document on file.');
      const type = TYPES.find((t) => t.mime === proof.contentType);
      if (!type) throw fail(404, 'No document on file.');
      res.set('Content-Type', type.mime).send(proof.bytes);
      return;
    }
    const file = user?.residency_doc_url;
    const path = file && join(UPLOAD_DIR, basename(file));
    if (!path || !existsSync(path)) throw fail(404, 'No document on file.');
    const type = TYPES.find((t) => path.endsWith(t.ext));
    res.sendFile(path, { headers: { 'Content-Type': type.mime } });
  }));
}
