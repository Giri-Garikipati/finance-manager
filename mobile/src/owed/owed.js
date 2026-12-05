// "Paid for someone else": what people owe you, what a payback covers, and when to remind
// you. Plain functions with no database, so every rule is quick to test. Amounts are whole
// paise (or cents).
//
// The idea: an expense with a person ("Medicines, for Mom") is money they owe you; an income
// with a person ("Mom paid back") is money they gave back. What they owe is the first minus
// the second, so a payback can cover several payments, or part of one.
import { addDays, daysBetween, shortDateLabel } from "../dates";
import { formatMoney, toPaise } from "../money";

/** After the first reminder, one every this many days until they've paid you back. */
export const REMIND_EVERY_DAYS = 3;

/** The choices on the payment form: remind me in this many days (0: don't). */
export const REMIND_CHOICES = [
  { days: 1, label: "Tomorrow" },
  { days: 3, label: "In 3 days" },
  { days: 7, label: "In a week" },
  { days: 0, label: "Don’t" },
];

// Oldest first: by date, then time (none counts as the start of the day), then id.
function oldestFirst(a, b) {
  const keyA = `${a.payment_date} ${a.payment_time ?? "00:00"}`;
  const keyB = `${b.payment_date} ${b.payment_time ?? "00:00"}`;
  return keyA < keyB ? -1 : keyA > keyB ? 1 : a.id - b.id;
}

/**
 * Who still owes you what. `rows` are the payments with a person (any order):
 * [{ id, type, name, amount_minor, currency, payment_date, payment_time, person_id, person_name, remind_on }]
 *
 * Paybacks pay off the oldest payments first, so after Mom pays back ₹1,000 of ₹840 + ₹450,
 * Medicines is paid and ₹290 of Groceries is still owed.
 *
 * Returns one entry per person and currency who owes you more than 0, A to Z:
 * [{ personId, personName, currency, owed, payments: [{ id, name, date, amount, left, remindOn }] }]
 * where `payments` are the ones not fully paid back, oldest first, and `left` is what's
 * still owed of each.
 */
export function whoOwesWhat(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (row.person_id == null) continue;
    const key = `${row.person_id}/${row.currency}`;
    if (!groups.has(key)) {
      groups.set(key, { personId: row.person_id, personName: row.person_name, currency: row.currency, spent: [], paidBack: 0 });
    }
    const group = groups.get(key);
    if (row.type === "expense") group.spent.push(row);
    else group.paidBack += row.amount_minor;
  }

  const owing = [];
  for (const group of groups.values()) {
    let paidBack = group.paidBack; // what's left of the paybacks to pay off payments with
    const payments = [];
    for (const row of [...group.spent].sort(oldestFirst)) {
      const covered = Math.min(row.amount_minor, paidBack);
      paidBack -= covered;
      if (covered < row.amount_minor) {
        payments.push({
          id: row.id,
          name: row.name,
          date: row.payment_date,
          amount: row.amount_minor,
          left: row.amount_minor - covered,
          remindOn: row.remind_on ?? null,
        });
      }
    }
    const owed = payments.reduce((sum, payment) => sum + payment.left, 0);
    if (owed > 0) {
      owing.push({ personId: group.personId, personName: group.personName, currency: group.currency, owed, payments });
    }
  }
  return owing.sort((a, b) => a.personName.localeCompare(b.personName) || a.currency.localeCompare(b.currency));
}

/**
 * What a payback of `amount` covers, in words, oldest first:
 * "Medicines (2 Dec) and part of Groceries (4 Dec)". Long lists end "and 3 more".
 */
export function paybackNote(group, amount, today) {
  const parts = [];
  let left = amount;
  for (const payment of group.payments) {
    if (left <= 0) break;
    const label = `${payment.name} (${shortDateLabel(payment.date, today)})`;
    parts.push(left >= payment.left ? label : `part of ${label}`);
    left -= payment.left;
  }
  const shown = parts.slice(0, 3);
  const more = parts.length - shown.length;
  const list = more > 0 ? `${shown.join(", ")} and ${more} more` : joinWithAnd(shown);
  return `For ${list}`;
}

function joinWithAnd(items) {
  return items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/**
 * The payment to save when someone pays you back `amount`: an income with their name, dated
 * today at `time`, that says what it was for. It isn't counted as income (it has a person).
 */
export function paybackPayment(group, amount, { today, time }) {
  return {
    type: "income",
    name: `${group.personName} paid back`,
    amount_minor: amount,
    currency: group.currency,
    payment_date: today,
    payment_time: time,
    note: paybackNote(group, amount, today),
    category_id: null,
    payment_method_id: null,
    tags: [],
    person: group.personName,
    remind_on: null,
  };
}

/**
 * What was typed as the amount paid back: { amount } or { error }. It can't be more than
 * they owe: anything extra is a gift, so it's better added as normal income.
 */
export function checkPayback(text, group) {
  const amount = toPaise(text);
  if (amount === null) return { error: "Enter an amount above 0, like 840." };
  if (amount > group.owed) {
    return {
      error: `That’s more than ${group.personName} owes you (${formatMoney(group.owed, group.currency)}). Add anything extra as income.`,
    };
  }
  return { amount };
}

/**
 * The words of a payback reminder.
 * hideAmounts: leave the amount out ("Mom owes you money"), for a lock screen others see.
 */
export function reminderWording(group, hideAmounts, today) {
  const what = joinWithAnd(group.payments.slice(0, 2).map((payment) => `${payment.name} (${shortDateLabel(payment.date, today)})`));
  const more = group.payments.length > 2 ? ` and ${group.payments.length - 2} more` : "";
  return {
    title: hideAmounts
      ? `${group.personName} owes you money`
      : `${group.personName} owes you ${formatMoney(group.owed, group.currency)}`,
    body: `For ${what}${more}. Tap “Received the money” once they’ve paid you back.`,
  };
}

/**
 * The payback reminders to book, from today up to `windowDays` ahead, at `time` ("09:00").
 * Each person's reminders start on the earliest reminder date of what they still owe, then
 * come every REMIND_EVERY_DAYS days, until they've paid you back (then they owe nothing, so
 * there are none). Payments with no reminder date ("Don't") never start any.
 * Today's is left out once its time has passed.
 *
 * Returns [{ id, date, time, title, body, kind: "payback", data }], soonest first.
 */
export function paybackReminders(groups, { today, nowTime, time, hideAmounts = false, windowDays }) {
  const until = addDays(today, windowDays);
  const planned = [];
  for (const group of groups) {
    const dates = group.payments.map((payment) => payment.remindOn).filter(Boolean).sort();
    if (dates.length === 0) continue;
    // Keep to the same rhythm from the first date, so booking again never shifts the days.
    let date = dates[0];
    if (date < today) {
      const steps = Math.ceil(daysBetween(date, today) / REMIND_EVERY_DAYS);
      date = addDays(date, steps * REMIND_EVERY_DAYS);
    }
    if (date === today && nowTime >= time) date = addDays(date, REMIND_EVERY_DAYS);
    const wording = reminderWording(group, hideAmounts, today);
    for (; date <= until; date = addDays(date, REMIND_EVERY_DAYS)) {
      planned.push({
        id: `payback-${group.personId}-${group.currency}-${date}`,
        date,
        time,
        ...wording,
        kind: "payback",
        // What the "Received the money" button records: what they owed when it was booked.
        data: { kind: "payback", personId: group.personId, currency: group.currency, amount: group.owed },
      });
    }
  }
  return planned.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.title.localeCompare(b.title)));
}
