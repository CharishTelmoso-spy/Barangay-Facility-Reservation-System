// All business dates use Philippine Standard Time (UTC+8, no daylight saving).
const OFFSET = 8 * 3600 * 1000;
const shifted = (d = new Date()) => new Date(d.getTime() + OFFSET);
export const nowPH = () => shifted().toISOString().slice(0, 19).replace('T', ' ');
export const todayPH = () => nowPH().slice(0, 10);
export function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') &&
  !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && addDays(s, 0) === s;
/** RULE 2: 3 days after date_booked, at 17:00. */
export const paymentDeadline = (dateBooked) => `${addDays(dateBooked.slice(0, 10), 3)} 17:00:00`;
