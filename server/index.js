import { createApp } from './app.js';
import { seed, FIRST_ADMIN } from './seed.js';
import { expireOverdue } from './rules.js';
import { closeDatabase, connectDatabase, findOne } from './db.js';

await connectDatabase();
if (await seed()) console.log(`New empty database. First login email: ${FIRST_ADMIN.email}; use INITIAL_ADMIN_PASSWORD.`);

const demo = process.env.DEMO_MODE
  ? process.env.DEMO_MODE === 'true'
  : !!await findOne('users', { email_normalized: 'juan@demo.ph' });

// RULE 2: automated expiration check, at startup and then every minute.
function sweep() {
  expireOverdue().then((ids) => {
    if (ids.length) console.log(`Auto-cancelled unpaid reservation(s): ${ids.join(', ')}`);
  }).catch((error) => console.error('Could not expire overdue reservations:', error));
}
sweep();
setInterval(sweep, Number(process.env.EXPIRY_INTERVAL_MS) || 60_000).unref();

const port = Number(process.env.PORT) || 3000;
const server = createApp({ demo }).listen(port, () => console.log(`Barangay Facility Reservation System: http://localhost:${port}`));
const shutdown = async () => {
  server.close(async () => {
    await closeDatabase();
    process.exit(0);
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
