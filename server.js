const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { db, q } = require('./db');
const PORT = process.env.PORT || 3000;
const PIN = process.env.ADMIN_PIN || '1234';
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.ico': 'image/x-icon' };

const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
const body = req => new Promise(r => { let b = ''; req.on('data', c => { b += c; if (b.length > 1e5) req.destroy(); }); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch { r({}); } }); });
const isAdmin = req => { const a = Buffer.from(String(req.headers['x-admin-pin'] || '')), b = Buffer.from(PIN); return a.length === b.length && crypto.timingSafeEqual(a, b); };

// Reserving runs in one transaction so two people can never grab the same slot.
const reserve = db.transaction(r => {
  if (q.conflict(r.facility, r.date, r.start, r.end)) return false;
  q.insert.run(r); q.log.run(r.id, 'created'); return true;
});
const changeStatus = db.transaction((id, status) => {
  const r = q.get(id); if (!r) return { code: 404, error: 'Not found.' };
  if (status === 'approved' && q.conflict(r.facility, r.date, r.start, r.end, id, "('approved')")) return { code: 409, error: 'Conflicts with an approved reservation.' };
  q.setStatus.run(status, id); q.log.run(id, status);
  return { code: 200, row: q.get(id) };
});

async function api(req, res, url) {
  if (req.method === 'GET' && url === '/api/facilities') return send(res, 200, q.facilities());
  if (req.method === 'GET' && url === '/api/reservations') {
    const admin = isAdmin(req);
    return send(res, 200, q.all().map(r => admin ? r : { id: r.id, facility: r.facility, date: r.date, start: r.start, end: r.end, purpose: r.purpose, status: r.status, name: r.name.split(' ')[0] + ' ' + (r.name.split(' ')[1] || '').slice(0, 1) }));
  }
  if (req.method === 'GET' && url === '/api/admin/check') return isAdmin(req) ? send(res, 200, { ok: true }) : send(res, 401, { error: 'Wrong PIN' });
  if (req.method === 'POST' && url === '/api/reservations') {
    const b = await body(req);
    const r = { id: crypto.randomBytes(6).toString('hex'), name: String(b.name || '').trim(), contact: String(b.contact || '').trim(), facility: b.facility, date: b.date, start: b.start, end: b.end, purpose: String(b.purpose || '').trim(), attendees: Math.max(0, parseInt(b.attendees) || 0) };
    const fac = q.facility(r.facility);
    if (!r.name || !r.contact || !r.purpose || !fac) return send(res, 400, { error: 'Please fill in all required fields.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !/^\d{2}:\d{2}$/.test(r.start) || !/^\d{2}:\d{2}$/.test(r.end)) return send(res, 400, { error: 'Invalid date or time.' });
    if (r.date < new Date().toISOString().slice(0, 10)) return send(res, 400, { error: 'Date cannot be in the past.' });
    if (r.start >= r.end) return send(res, 400, { error: 'End time must be after start time.' });
    if (r.attendees > fac.capacity) return send(res, 400, { error: `${fac.name} holds up to ${fac.capacity} people.` });
    if (!reserve(r)) return send(res, 409, { error: 'That time slot is already reserved or pending. Please pick another.' });
    return send(res, 201, { id: r.id });
  }
  const m = url.match(/^\/api\/reservations\/(\w+)$/);
  if (m && req.method === 'PATCH') {
    if (!isAdmin(req)) return send(res, 401, { error: 'Admin PIN required.' });
    const b = await body(req);
    if (!['approved', 'rejected', 'cancelled', 'pending'].includes(b.status)) return send(res, 400, { error: 'Bad status.' });
    const out = changeStatus(m[1], b.status);
    return send(res, out.code, out.row || { error: out.error });
  }
  send(res, 404, { error: 'Not found.' });
}

const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  if (url.startsWith('/api/')) return api(req, res, url).catch(e => { console.error(e); send(res, 500, { error: 'Server error.' }); });
  const file = path.normalize(path.join(PUB, url === '/' ? 'index.html' : url));
  if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (e, data) => {
    if (e) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});
server.listen(PORT, () => console.log(`Barangay reservation system: http://localhost:${PORT}  (admin PIN: ${PIN})`));
process.on('SIGINT', () => { db.close(); process.exit(0); });
