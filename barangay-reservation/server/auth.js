import { scryptSync, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
import { get } from './db.js';
import { fail } from './util.js';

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
  const data = JSON.parse(Buffer.from(body, 'base64url'));
  return data.exp > Date.now() ? data : null;
}
export const publicUser = ({ password_hash, ...u }) => u;

/** Express middleware: requires a login, optionally limited to certain roles. */
export const requireRole = (...roles) => (req, res, next) => {
  const data = readToken((req.headers.authorization || '').replace('Bearer ', ''));
  const user = data && get('SELECT * FROM users WHERE user_id = ?', data.id);
  if (!user) return next(fail(401, 'Please log in again.'));
  if (roles.length && !roles.includes(user.role)) return next(fail(403, 'Your role cannot do this.'));
  req.user = publicUser(user);
  next();
};
