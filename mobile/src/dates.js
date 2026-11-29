// Dates are saved as text like "2026-11-27" (year-month-day), always in the phone's own
// time zone. Written this way they sort correctly as plain text, so the database can
// find "everything in November" quickly.

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function twoDigits(number) {
  return String(number).padStart(2, "0");
}

/** A JavaScript Date -> "2026-11-27", using the phone's own calendar day. */
export function toDateKey(date) {
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
}

/** Today's date as "2026-11-29". `now` can be passed in by tests. */
export function todayKey(now = new Date()) {
  return toDateKey(now);
}

/** "2026-11-30" plus 1 day -> "2026-12-01". Negative numbers go back in time. */
export function addDays(key, days) {
  const [year, month, day] = key.split("-").map(Number);
  // Midday, so a clock change (summer time) can never push it into another day.
  return toDateKey(new Date(year, month - 1, day + days, 12));
}

/** True for a real date written like "2026-11-27"; false for "2026-02-30" or "27/11/2026". */
export function isRealDate(key) {
  if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12);
  // JavaScript quietly turns 30 Feb into 2 Mar, so check that nothing moved.
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/**
 * How a date is shown: "Today, 29 Nov", "Yesterday, 28 Nov", "Fri, 27 Nov".
 * The year is added only when it isn't this year: "Wed, 31 Dec 2025".
 */
export function dayLabel(key, today) {
  const [year, month, day] = key.split("-").map(Number);
  const thisYear = Number(today.slice(0, 4));
  const shortDate = `${day} ${MONTH_NAMES[month - 1]}${year === thisYear ? "" : ` ${year}`}`;

  if (key === today) return `Today, ${shortDate}`;
  if (key === addDays(today, -1)) return `Yesterday, ${shortDate}`;
  if (key === addDays(today, 1)) return `Tomorrow, ${shortDate}`;
  const weekday = DAY_NAMES[new Date(year, month - 1, day, 12).getDay()];
  return `${weekday}, ${shortDate}`;
}
