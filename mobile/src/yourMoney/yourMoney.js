// "Your money": all the money you have, carried over from month to month. Plain functions
// with no database, so every rule is quick to test. Amounts are whole paise (or cents).
//
// The app only knows the payments you recorded, so it needs one fact from you: what you
// really had at some moment (a "balance check", like "₹23,400 on 6 Dec at 10:15"). From
// there it adds every payment in and takes every payment out, month after month. Each later
// check sets the total to what you said, and the difference shows as "Unrecorded" (a chai you
// forgot, a bank fee). Only checks are saved; everything else is worked out each time, so
// changing an old payment later still gives the right totals.
import { addMonths, monthOf } from "../dates";
import { toPaise } from "../money";

// The moment of a payment or check, for putting them in order: "2026-12-06 10:15".
// A payment with no time counts as the start of its day.
function moment(date, time) {
  return `${date} ${time ?? "00:00"}`;
}

/**
 * What you had at the start of each month, what came in and went out, and what was left.
 *
 * payments:  [{ type, amount_minor, payment_date, payment_time }] in one currency, up to today.
 *            All of them, including money for someone else: it really left (or came back to)
 *            your account.
 * checks:    [{ id, amount_minor, check_date, check_time }] in the same currency
 * thisMonth: "2026-12"
 *
 * Returns {
 *   checked: true once you've told the app what you have (before that, it starts from 0),
 *   months:  [{ month, start, in, out, unrecorded, left }], oldest first, from the first month
 *            with a payment or check up to thisMonth. Each month starts with the one before's left:
 *            left = start + in − out + unrecorded
 *   now:     what you have now (this month's left)
 *   checks:  [{ id, difference }]: how far the app's total was from what you said (0 for the first)
 * }
 * A payment and a check at the same minute: the payment counts first (you'd already paid).
 */
export function moneyByMonth(payments, checks, thisMonth) {
  const events = [
    ...payments.map((payment) => ({
      at: moment(payment.payment_date, payment.payment_time),
      first: 0,
      month: monthOf(payment.payment_date),
      payment,
    })),
    ...checks.map((check) => ({ at: moment(check.check_date, check.check_time), first: 1, month: monthOf(check.check_date), check })),
  ]
    .filter((event) => event.month <= thisMonth)
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.first - b.first));

  const change = (payment) => (payment.type === "income" ? payment.amount_minor : -payment.amount_minor);

  // Where it all starts: the first check, minus what came in and went out before it.
  // So the first check always fits exactly, and the payments before it lead up to it.
  let opening = 0;
  const firstCheck = events.findIndex((event) => event.check);
  if (firstCheck >= 0) {
    const before = events.slice(0, firstCheck).reduce((sum, event) => sum + change(event.payment), 0);
    opening = events[firstCheck].check.amount_minor - before;
  }

  // Go through everything in order, keeping a running total.
  const byMonth = new Map();
  const differences = [];
  let running = opening;
  for (const event of events) {
    if (!byMonth.has(event.month)) byMonth.set(event.month, { in: 0, out: 0, unrecorded: 0 });
    const totals = byMonth.get(event.month);
    if (event.check) {
      const difference = event.check.amount_minor - running;
      totals.unrecorded += difference;
      differences.push({ id: event.check.id, difference });
      running = event.check.amount_minor;
    } else if (event.payment.type === "income") {
      totals.in += event.payment.amount_minor;
      running += event.payment.amount_minor;
    } else {
      totals.out += event.payment.amount_minor;
      running -= event.payment.amount_minor;
    }
  }

  // One row per month, with no gaps: a month with nothing in it starts and ends the same.
  const months = [];
  let start = opening;
  const firstMonth = events.length > 0 ? events[0].month : thisMonth;
  for (let month = firstMonth; month <= thisMonth; month = addMonths(month, 1)) {
    const totals = byMonth.get(month) ?? { in: 0, out: 0, unrecorded: 0 };
    const left = start + totals.in - totals.out + totals.unrecorded;
    months.push({ month, start, ...totals, left });
    start = left;
  }

  return { checked: checks.length > 0, months, now: start, checks: differences };
}

/**
 * What was typed as the money you have: "23,400" -> { amount: 2340000 }. 0 is fine, and so is
 * a minus sign for an overdrawn account ("-500"). Empty or not a number -> { error }.
 */
export function parseBalance(text) {
  const clean = String(text ?? "").replace(/,/g, "").replace(/\s/g, "").replace("−", "-");
  const minus = clean.startsWith("-");
  const digits = minus ? clean.slice(1) : clean;
  if (/^0+(\.0{1,2})?$/.test(digits)) return { amount: 0 };
  const amount = toPaise(digits);
  if (amount === null) return { error: "Enter how much you have, like 23400." };
  return { amount: minus ? -amount : amount };
}
