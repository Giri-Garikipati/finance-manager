// Everything the app asks the database about payments. Screens call these functions
// instead of writing SQL themselves, so all the payment SQL lives in this one file.
//
// `db` is the open database: expo-sqlite's on the phone, an in-memory one in tests.
// The "?" marks are filled in by SQLite with the values in the list, which keeps
// typed text from ever being treated as SQL.

/** Saves a payment checked by validatePayment. Returns its new id. */
export async function addPayment(db, payment) {
  const result = await db.runAsync(
    `INSERT INTO payments (type, name, amount_minor, currency, payment_date, note)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [payment.type, payment.name, payment.amount_minor, payment.currency, payment.payment_date, payment.note]
  );
  return result.lastInsertRowId;
}

/** How many payments are saved. */
export async function countPayments(db) {
  const row = await db.getFirstAsync("SELECT COUNT(*) AS count FROM payments");
  return row.count;
}

/** Deletes every payment. Only the preview's test-data button uses this. */
export async function deleteAllPayments(db) {
  await db.runAsync("DELETE FROM payments");
}
