// What the screen shows for the short codes the back end uses.
// Codes never change; these labels can.
export const PAYMENT_METHOD_LABELS = {
  cash: "Cash",
  upi: "UPI",
  debit_card: "Debit card",
  credit_card: "Credit card",
  net_banking: "Net banking",
  bank_transfer: "Bank transfer",
  wallet: "Wallet",
  pay_later: "Pay later / EMI",
  not_recorded: "Not recorded",
};

/** "2026-11" -> "November 2026" */
export function monthName(month) {
  const [year, number] = month.split("-").map(Number);
  return new Date(year, number - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

/** "2026-11" -> "Nov" */
export function shortMonthName(month) {
  const [year, number] = month.split("-").map(Number);
  return new Date(year, number - 1, 1).toLocaleDateString("en-IN", { month: "short" });
}

/** This month as "2026-11", from the browser's own clock. */
export function thisMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
