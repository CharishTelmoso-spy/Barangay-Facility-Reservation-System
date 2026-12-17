import express from 'express';
import { join } from 'node:path';
import { ROOT } from './db.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import reservationRoutes from './routes/reservations.js';
import adminRoutes from './routes/admin.js';

export function createApp({ demo = false } = {}) {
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
  app.get('/favicon.ico', (req, res) => res.redirect('/favicon.svg'));
  app.use(express.static(join(ROOT, 'public')));

  // Central error handler: turns database constraint errors into readable messages.
  app.use((err, req, res, next) => {
    let { status, message } = err;
    if (err.code === 11000) [status, message] = [409, 'A record with that email, name, or number already exists.'];
    if (!status) { console.error(err); [status, message] = [500, 'Unexpected server error.']; }
    res.status(status).json({ error: message });
  });
  return app;
}
