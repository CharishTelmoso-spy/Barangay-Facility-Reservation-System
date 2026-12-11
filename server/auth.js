import { scryptSync, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
import { findOne } from './db.js';
import { asyncRoute, fail } from './util.js';

if (process.env.NODE_ENV === 'production' && !process.env.AUTH_SECRET) {
  throw new Error('AUTH_SECRET is required in production.');
}
const SECRET = process.env.AUTH_SECRET || randomBytes(32).toString('hex');
const TTL = 8 * 3600 * 1000;

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}
export function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(Buffer.from(hash, 'hex'), scryptSync(password, salt, 64));
}
const sign = (body) => createHmac('sha256', SECRET).update(body).digest('base64url');
export function createToken(userId) {
  const body = Buffer.from(JSON.stringify({ id: userId, exp: Date.now() + TTL })).toString('base64url');
  return `${body}.${sign(body)}`;
}
function readToken(token = '') {
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = Buffer.from(sign(body));
  if (expected.length !== Buffer.byteLength(sig) || !timingSafeEqual(expected, Buffer.from(sig))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url'));
    return data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}
export const publicUser = ({ password_hash, _id, email_normalized, reservation_version, residency_doc_storage, ...u }) => u;

/** Express middleware: requires a login, optionally limited to certain roles. */
export const requireRole = (...roles) => asyncRoute(async (req, res, next) => {
  const data = readToken((req.headers.authorization || '').replace('Bearer ', ''));
  const user = data && await findOne('users', { user_id: data.id });
  if (!user) return next(fail(401, 'Please log in again.'));
  if (roles.length && !roles.includes(user.role)) return next(fail(403, 'Your role cannot do this.'));
  req.user = publicUser(user);
  next();
});
