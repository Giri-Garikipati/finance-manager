// The dashboard's maths, the same as the Python back end's (backend/app/months.py and
// routers/dashboard.py). Plain functions with no database, so they're quick to test.
import { currencySymbol } from "../money";
import { roundDiv } from "../recurring/schedule";

/**
 * A short amount for a chart's side labels, from whole rupees (or euros): 15000 -> "₹15k",
 * 1500 -> "₹1.5k", 800 -> "₹800". Only for labels; totals on screen use formatMoney.
 */
export function compactMoney(amount, currency) {
  const symbol = currencySymbol(currency);
  if (amount >= 10000) return `${symbol}${Math.round(amount / 1000)}k`;
  if (amount >= 1000) return `${symbol}${Math.round(amount / 100) / 10}k`;
  return `${symbol}${Math.round(amount)}`;
}

/**
 * `part` as a whole percent of `whole`, rounded to the nearest one, with whole numbers only.
 * null if `whole` is 0 or less, because "a percentage of nothing" has no honest answer.
 */
export function percent(part, whole) {
  if (whole <= 0) return null;
  const sign = part < 0 ? -1 : 1;
  return sign * roundDiv(Math.abs(part) * 100, whole);
}

/**
 * What share of the money that came in you kept: (received - spent) / received.
 * Negative in a month you spent more than came in; null with no income.
 */
export function savingsRate(spent, received) {
  return percent(received - spent, received);
}

/**
 * Turns totals per category ([{ category_id, total }]) into main categories, each holding
 * its sub-categories, largest first:
 *
 * { total, mains: [{ id, name, total, share, direct, subs: [{ id, name, total }] }] }
 *
 * - A sub-category's money counts in its main category.
 * - `direct` is money put on the main category itself (like the mess fee on Food & dining).
 * - Payments with no category (or one that no longer exists) go under "Uncategorised"
 *   (id null).
 * `categories` is the list from listCategories.
 */
export function groupByMain(perCategory, categories) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const mains = new Map();

  function mainEntry(id, name) {
    if (!mains.has(id)) mains.set(id, { id, name, total: 0, direct: 0, subs: [] });
    return mains.get(id);
  }

  for (const { category_id: categoryId, total } of perCategory) {
    const category = byId.get(categoryId);
    if (!category) {
      const entry = mainEntry(null, "Uncategorised");
      entry.total += total;
      entry.direct += total;
    } else if (category.parent_id === null) {
      const entry = mainEntry(category.id, category.name);
      entry.total += total;
      entry.direct += total;
    } else {
      const parent = byId.get(category.parent_id);
      const entry = mainEntry(parent.id, parent.name);
      entry.total += total;
      entry.subs.push({ id: category.id, name: category.name, total });
    }
  }

  const grandTotal = [...mains.values()].reduce((sum, entry) => sum + entry.total, 0);
  const result = [...mains.values()].map((entry) => ({
    ...entry,
    share: percent(entry.total, grandTotal),
    subs: entry.subs.sort((a, b) => b.total - a.total),
  }));
  result.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  return { total: grandTotal, mains: result };
}
