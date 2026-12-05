// What the app asks the database about money people owe you (see owed.js for the rules).
import { nowTime, todayKey } from "../dates";
import { addPayment } from "../payments/paymentsDb";
import { paybackPayment, whoOwesWhat } from "./owed";

/** Who still owes you what: see whoOwesWhat. */
export async function listOwed(db) {
  const rows = await db.getAllAsync(
    `SELECT p.id, p.type, p.name, p.amount_minor, p.currency, p.payment_date, p.payment_time,
            p.person_id, pe.name AS person_name, p.remind_on
     FROM payments p
     JOIN people pe ON pe.id = p.person_id`
  );
  return whoOwesWhat(rows);
}

/** The ids of payments for someone that aren't fully paid back yet, for the history's labels. */
export async function owedPaymentIds(db) {
  const ids = new Set();
  for (const group of await listOwed(db)) {
    for (const payment of group.payments) ids.add(payment.id);
  }
  return ids;
}

/**
 * Records that someone paid you back: adds a payment like "Mom paid back ₹840, for Medicines
 * (2 Dec)", dated now. It's never more than they owe right now (an old notification can't
 * record more than is still owed). Returns the saved payment (with its id), or null when
 * they owe you nothing.
 */
export async function recordPayback(db, { personId, currency, amount }, now = new Date()) {
  const group = (await listOwed(db)).find((one) => one.personId === personId && one.currency === currency);
  if (!group) return null;
  const paid = Math.min(amount, group.owed);
  if (!(paid > 0)) return null;
  const payment = paybackPayment(group, paid, { today: todayKey(now), time: nowTime(now) });
  const id = await addPayment(db, payment);
  return { ...payment, id };
}
