export const fail = (status, message) => Object.assign(new Error(message), { status });
export const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
export const money = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export function text(value, label, max = 200) {
  const s = String(value ?? '').trim();
  if (!s) throw fail(400, `${label} is required.`);
  if (s.length > max) throw fail(400, `${label} is too long (max ${max} characters).`);
  return s;
}
export function number(value, label, { min = 0, max = 1e7, integer = false } = {}) {
  const n = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) {
    throw fail(400, `${label} must be ${integer ? 'a whole number' : 'a number'} from ${min} to ${max}.`);
  }
  return n;
}
export function oneOf(value, options, label) {
  if (!options.includes(value)) throw fail(400, `${label} must be one of: ${options.join(', ')}.`);
  return value;
}
