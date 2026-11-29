// Adds up recurring payments for the Subscriptions tab. Plain functions, quick to test.
import { monthlyCost, roundDiv, yearlyCost } from "./schedule";

/**
 * The active recurring payments of one type ("expense" or "income"), grouped by kind (their
 * category's name) and added up per currency, because rupees and euros can't be added:
 *
 * [{ currency: "INR", monthly, yearly, count,
 *    kinds: [{ kind: "Video streaming", monthly, yearly, items: [...] }, ...] }]
 *
 * Kinds come most expensive first. A monthly figure is the yearly cost divided by 12,
 * rounded once at the end, so the kinds always add up to the total per year exactly.
 */
export function summarise(recurring, type) {
  const byCurrency = new Map();
  for (const item of recurring) {
    if (item.status !== "active" || item.type !== type) continue;
    if (!byCurrency.has(item.currency)) byCurrency.set(item.currency, new Map());
    const kinds = byCurrency.get(item.currency);
    const kind = item.category_name ?? "Other";
    if (!kinds.has(kind)) kinds.set(kind, []);
    kinds.get(kind).push(item);
  }

  const result = [];
  for (const [currency, kinds] of byCurrency) {
    const kindRows = [...kinds].map(([kind, items]) => {
      const yearly = items.reduce((sum, item) => sum + yearlyCost(item.amount_minor, item.frequency), 0);
      return { kind, monthly: roundDiv(yearly, 12), yearly, items };
    });
    kindRows.sort((a, b) => b.monthly - a.monthly || a.kind.localeCompare(b.kind));
    const yearly = kindRows.reduce((sum, row) => sum + row.yearly, 0);
    result.push({
      currency,
      monthly: roundDiv(yearly, 12),
      yearly,
      count: kindRows.reduce((sum, row) => sum + row.items.length, 0),
      kinds: kindRows,
    });
  }
  return result.sort((a, b) => a.currency.localeCompare(b.currency));
}

/** One recurring payment's cost per month, for showing next to it. */
export function itemMonthlyCost(item) {
  return monthlyCost(item.amount_minor, item.frequency);
}
