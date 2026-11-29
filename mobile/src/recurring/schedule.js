// Date and money maths for recurring payments, the same as the Python back end's
// (backend/app/schedule.py). Plain functions, so they're quick to test.
import { addDays, monthDays } from "../dates";

export const FREQUENCIES = ["weekly", "monthly", "yearly"];

const TIMES_PER_YEAR = { weekly: 52, monthly: 12, yearly: 1 };

function twoDigits(number) {
  return String(number).padStart(2, "0");
}

/** `anchorDay` in that month, or the month's last day if the month is shorter: (2027, 2, 31) -> "2027-02-28". */
export function sameDayOrLast(year, month, anchorDay) {
  const lastDay = Number(monthDays(`${year}-${twoDigits(month)}`).last.slice(8, 10));
  return `${year}-${twoDigits(month)}-${twoDigits(Math.min(anchorDay, lastDay))}`;
}

/**
 * The due date after `current` ("2026-11-05").
 * `anchorDay` is the day of the month the schedule started on, like 31. It's passed in
 * separately so a monthly payment goes 31 Jan, 28 Feb, 31 Mar, and never gets stuck on the 28th.
 */
export function nextDue(current, frequency, anchorDay) {
  const [year, month] = current.split("-").map(Number);
  if (frequency === "weekly") return addDays(current, 7);
  if (frequency === "monthly") {
    return month === 12 ? sameDayOrLast(year + 1, 1, anchorDay) : sameDayOrLast(year, month + 1, anchorDay);
  }
  if (frequency === "yearly") return sameDayOrLast(year + 1, month, anchorDay);
  throw new Error(`Unknown frequency: ${frequency}`);
}

/**
 * When a paused recurring payment is resumed, the due dates that fell while it was paused
 * are skipped, not added: the next due date jumps to the first one on or after `today`.
 */
export function skipMissed(nextDueDate, frequency, anchorDay, today) {
  let next = nextDueDate;
  while (next < today) next = nextDue(next, frequency, anchorDay);
  return next;
}

/** Divides whole numbers and rounds to the nearest one (halves round up), with no decimals. */
export function roundDiv(amount, parts) {
  return Math.floor((amount * 2 + parts) / (parts * 2));
}

/** What a recurring payment costs in a year, exactly, in paise. */
export function yearlyCost(amountMinor, frequency) {
  return amountMinor * TIMES_PER_YEAR[frequency];
}

/** The average cost per month: the yearly cost divided by 12, rounded to the nearest paisa. */
export function monthlyCost(amountMinor, frequency) {
  return roundDiv(yearlyCost(amountMinor, frequency), 12);
}
