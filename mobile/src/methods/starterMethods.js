// The payment methods the app starts with, the same as the Python back end's list
// (backend/app/models.py, PAYMENT_METHODS), written for people instead of as codes.
//
// Database change number 3 adds them once. After that they're yours: rename them, add
// your own ("HDFC credit card") or delete them in Settings. Because this list is part of
// change 3, don't edit it once the app is on a phone.

export const STARTER_METHODS = [
  "Cash",
  "UPI",
  "Debit card",
  "Credit card",
  "Net banking",
  "Bank transfer",
  "Wallet",
  "Pay later",
];

/** Adds the starter list to an empty payment_methods table (used by database change 3). */
export async function addStarterMethods(db) {
  for (const name of STARTER_METHODS) {
    await db.runAsync("INSERT INTO payment_methods (name) VALUES (?)", [name]);
  }
}
