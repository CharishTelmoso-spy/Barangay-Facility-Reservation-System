import { createApp } from './app.js';
import { seed, FIRST_ADMIN } from './seed.js';
import { expireOverdue } from './rules.js';

if (seed()) {
  console.log(`New empty database. First login: ${FIRST_ADMIN.email} / ${FIRST_ADMIN.password} (change this password).`);
}

// RULE 2: automated expiration check, at startup and then every minute.
function sweep() {
  const ids = expireOverdue();
  if (ids.length) console.log(`Auto-cancelled unpaid reservation(s): ${ids.join(', ')}`);
}
sweep();
setInterval(sweep, Number(process.env.EXPIRY_INTERVAL_MS) || 60_000).unref();

const port = Number(process.env.PORT) || 3000;
createApp().listen(port, () => console.log(`Barangay Facility Reservation System: http://localhost:${port}`));
