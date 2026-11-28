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

/** A short label for chart axes: 7366650 -> "₹73.7k". */
export function formatShort(amountMinor, currency) {
  const symbol = currency === "EUR" ? "€" : "₹";
  const units = amountMinor / 100;
  if (Math.abs(units) >= 1000) return `${symbol}${(units / 1000).toFixed(1)}k`;
  return `${symbol}${Math.round(units)}`;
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
