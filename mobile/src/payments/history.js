// Turns a list of payments into what the history screen shows: days and totals.
// Plain functions with no database, so they're quick to test.

/**
 * Groups payments (already newest first) by day:
 * [{ date: "2026-11-29", payments: [...] }, { date: "2026-11-27", payments: [...] }]
 */
export function groupByDay(payments) {
  const days = [];
  for (const payment of payments) {
    const lastDay = days[days.length - 1];
    if (lastDay && lastDay.date === payment.payment_date) {
      lastDay.payments.push(payment);
    } else {
      days.push({ date: payment.payment_date, payments: [payment] });
    }
  }
  return days;
}

/**
 * Adds up money spent and received, separately for each currency, because rupees and
 * euros can't be added together: [{ currency: "INR", spent: 24950, received: 1500000 }].
 * Payments for someone else and their paybacks aren't your own, so they're left out.
 */
export function totals(payments) {
  const byCurrency = {};
  for (const payment of payments) {
    if (!byCurrency[payment.currency]) {
      byCurrency[payment.currency] = { currency: payment.currency, spent: 0, received: 0 };
    }
    const total = byCurrency[payment.currency];
    if (payment.person_id != null) continue; // for someone else: shown, but not counted
    if (payment.type === "expense") {
      total.spent += payment.amount_minor;
    } else {
      total.received += payment.amount_minor;
    }
  }
  return Object.values(byCurrency).sort((a, b) => a.currency.localeCompare(b.currency));
}
