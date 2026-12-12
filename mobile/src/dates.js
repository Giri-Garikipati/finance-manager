// Dates are saved as text like "2026-11-27" (year-month-day), always in the phone's own
// time zone. Written this way they sort correctly as plain text, so the database can
// find "everything in November" quickly.

// Months are written like "2026-11".

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const FULL_DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL_MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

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

/** A short date: "2 Dec", with the year only when it isn't this year: "31 Dec 2025". */
export function shortDateLabel(key, today) {
  const [year, month, day] = key.split("-").map(Number);
  return `${day} ${MONTH_NAMES[month - 1]}${year === Number(today.slice(0, 4)) ? "" : ` ${year}`}`;
}

/** A date written out in full, for Home's greeting: "2026-12-13" -> "Sunday, 13 December". */
export function longDateLabel(key) {
  const [year, month, day] = key.split("-").map(Number);
  const weekday = FULL_DAY_NAMES[new Date(year, month - 1, day, 12).getDay()];
  return `${weekday}, ${day} ${FULL_MONTH_NAMES[month - 1]}`;
}

/** The month a date is in: "2026-11-27" -> "2026-11". */
export function monthOf(key) {
  return key.slice(0, 7);
}

/** "2026-12" plus 1 month -> "2027-01". Negative numbers go back. */
export function addMonths(month, count) {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(year, monthNumber - 1 + count, 1, 12);
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}`;
}

/** The first and last day of a month: "2028-02" -> { first: "2028-02-01", last: "2028-02-29" }. */
export function monthDays(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  // Day 0 of the next month is the last day of this one.
  const lastDay = new Date(year, monthNumber, 0, 12).getDate();
  return { first: `${month}-01`, last: `${month}-${twoDigits(lastDay)}` };
}

/** The `count` months ending with `month`, oldest first: ("2027-01", 3) -> ["2026-11", "2026-12", "2027-01"]. */
export function monthsUpTo(month, count) {
  const months = [];
  for (let back = count - 1; back >= 0; back--) months.push(addMonths(month, -back));
  return months;
}

/** The 12 months of a year: 2026 -> ["2026-01", "2026-02", …, "2026-12"]. */
export function monthsOfYear(year) {
  return MONTH_NAMES.map((name, index) => `${year}-${twoDigits(index + 1)}`);
}

/** Whether a month can be picked: not before `min` and not after `max` (either can be left out). */
export function monthInRange(month, min, max) {
  return (!min || month >= min) && (!max || month <= max);
}

// The calendar's column headings, Sunday first (like most phone calendars in India).
export const CALENDAR_DAYS = DAY_NAMES.map((name) => name.slice(0, 2)); // "Su", "Mo", …

/**
 * A month as calendar rows of 7 days, Sunday first. The empty places before the 1st and
 * after the last day are null, so each day sits under its weekday. December 2026 starts on
 * a Tuesday: [[null, null, "2026-12-01", "2026-12-02", …], …, ["2026-12-27", …, "2026-12-31", null, null]].
 */
export function calendarWeeks(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  const firstWeekday = new Date(year, monthNumber - 1, 1, 12).getDay(); // 0 = Sunday
  const dayCount = Number(monthDays(month).last.slice(8));
  const places = Array(firstWeekday).fill(null);
  for (let day = 1; day <= dayCount; day++) places.push(`${month}-${twoDigits(day)}`);
  while (places.length % 7 !== 0) places.push(null);

  const weeks = [];
  for (let start = 0; start < places.length; start += 7) weeks.push(places.slice(start, start + 7));
  return weeks;
}

/** "2026-11" -> "Nov". */
export function shortMonthLabel(month) {
  return MONTH_NAMES[Number(month.slice(5, 7)) - 1];
}

/** "2026-11" -> "November 2026". */
export function monthLabel(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  return `${FULL_MONTH_NAMES[monthNumber - 1]} ${year}`;
}

/** A moment shown with the time, in the phone's own time zone: "29 Nov 2026, 4:12 pm". */
export function dateTimeLabel(date) {
  return `${date.getDate()} ${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}, ${timeLabel(nowTime(date))}`;
}

// Times of day are saved as text like "14:05" (24-hour), so they sort correctly as text.

/** The phone's current time as "14:05". `now` can be passed in by tests. */
export function nowTime(now = new Date()) {
  return `${twoDigits(now.getHours())}:${twoDigits(now.getMinutes())}`;
}

/** Whether text is a real time written "HH:MM": "09:05" yes; "9:5", "25:00" no. */
export function isRealTime(text) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(text ?? ""));
}

/** How a time is shown: "14:05" -> "2:05 pm", "00:30" -> "12:30 am", "12:00" -> "12:00 pm". */
export function timeLabel(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return `${hours % 12 === 0 ? 12 : hours % 12}:${twoDigits(minutes)} ${hours < 12 ? "am" : "pm"}`;
}

/** Whole calendar days from one date to another: ("2026-11-28", "2026-11-29") -> 1. */
export function daysBetween(fromKey, toKey) {
  // Counted in UTC, where every day has exactly 24 hours (no clock changes), so the
  // division always gives a whole number.
  const dayNumber = (key) => {
    const [year, month, day] = key.split("-").map(Number);
    return Date.UTC(year, month - 1, day) / 86400000;
  };
  return dayNumber(toKey) - dayNumber(fromKey);
}
