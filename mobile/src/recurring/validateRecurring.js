// The rules for a recurring payment's schedule, the same as the Python back end's
// (backend/app/routers/recurring.py and schemas.py). The payment's own fields (name,
// amount, category...) are checked by validatePayment, like any payment.
import { addDays, isRealDate } from "../dates";
import { FREQUENCIES } from "./schedule";

/** How far back a start date can be, so one tap can't add years of payments by mistake. */
export const MAX_BACKFILL_DAYS = 365;

/**
 * Checks { frequency, startDate, endDate } (endDate may be null). Returns {} when all is
 * well, or { errors } with a plain-words message per field.
 */
export function validateRecurring({ frequency, startDate, endDate = null }, today) {
  const errors = {};
  if (!FREQUENCIES.includes(frequency)) {
    errors.frequency = "Choose weekly, monthly or yearly.";
  }
  if (!isRealDate(startDate)) {
    errors.date = "Pick a real date.";
  } else if (startDate < addDays(today, -MAX_BACKFILL_DAYS)) {
    errors.date = "A repeating payment can start at most a year ago.";
  }
  if (endDate !== null) {
    if (!isRealDate(endDate)) errors.endDate = "Pick a real date.";
    else if (isRealDate(startDate) && endDate < startDate) errors.endDate = "The end can’t be before the start.";
  }
  return Object.keys(errors).length > 0 ? { errors } : {};
}
