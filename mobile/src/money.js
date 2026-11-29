// Money helpers. Amounts are always whole paise (or cents), like 24950 for Rs 249.50.
// Dividing by 100 happens only to SHOW an amount, never to save or add one up.

/** 4500000, "INR" -> "₹45,000.00" (Indian grouping: 1234567890 -> "₹1,23,45,678.90"). */
export function formatMoney(amountMinor, currency) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}

// The currency a new payment starts with. Each payment still saves its own currency,
// so EUR can be added later without changing old payments.
export const DEFAULT_CURRENCY = "INR";

const SYMBOLS = { INR: "₹", EUR: "€" };

/** "INR" -> "₹". A currency without a symbol here shows its code, like "USD". */
export function currencySymbol(currency) {
  return SYMBOLS[currency] ?? currency;
}

/**
 * What someone typed -> whole paise, or null if it isn't a valid amount above 0.
 * "249.50" -> 24950, "1,249.5" -> 124950, "80" -> 8000. Uses whole numbers only, never floats.
 */
export function toPaise(text) {
  const clean = String(text ?? "").replace(/,/g, "").trim();
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(clean)) return null;
  const [whole, fraction = ""] = clean.split(".");
  const paise = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  return paise > 0 ? paise : null;
}

/** Whole paise -> text for the form to show: 24950 -> "249.50" (toPaise in reverse). */
export function toAmountText(amountMinor) {
  const rupees = Math.floor(amountMinor / 100);
  const paise = String(amountMinor % 100).padStart(2, "0");
  return `${rupees}.${paise}`;
}
