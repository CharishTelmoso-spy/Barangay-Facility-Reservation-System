import express from 'express';
import { join } from 'node:path';
import { ROOT, get } from './db.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import reservationRoutes from './routes/reservations.js';
import adminRoutes from './routes/admin.js';

// Demo tools appear only when the sample accounts exist, unless DEMO_MODE says otherwise.
const hasSamples = () => process.env.DEMO_MODE
  ? process.env.DEMO_MODE === 'true'
  : !!get("SELECT 1 FROM users WHERE email = 'juan@demo.ph'");

export function createApp({ demo = hasSamples() } = {}) {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use((req, res, next) => { req.body ??= {}; next(); });
  // CORS for local frontend on port 80 (XAMPP) calling backend on port 3000
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', 'http://localhost');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  });

  app.get('/api/config', (req, res) => res.json({ demo }));
  authRoutes(app);
  catalogRoutes(app);
  reservationRoutes(app, { demo });
  adminRoutes(app);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route.' }));
  app.use(express.static(join(ROOT, 'public')));

  // Central error handler: turns database constraint errors into readable messages.
  app.use((err, req, res, next) => {
    let { status, message } = err;
    if (/SCHEDULE_CONFLICT/.test(message)) [status, message] = [409, 'Schedule conflict: that time slot is already booked.'];
    else if (/FOREIGN KEY/.test(message)) [status, message] = [409, 'Cannot delete: other records refer to this one. Set it to Inactive or Maintenance instead.'];
    else if (/UNIQUE constraint/.test(message)) [status, message] = [409, 'A record with that name or number already exists.'];
    else if (/CHECK constraint/.test(message)) [status, message] = [400, 'A value breaks a database rule.'];
    if (!status) { console.error(err); [status, message] = [500, 'Unexpected server error.']; }
    res.status(status).json({ error: message });
  });
  return app;
}
