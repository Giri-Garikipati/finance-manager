// The ready-made categories the app starts with: 17 main categories and 93 sub-categories,
// the same list as the Python back end (backend/app/starter_categories.py).
//
// Database change number 2 adds them once. After that they're yours: rename, add or
// delete any of them in Settings. Because this list is part of change 2, don't edit it
// once the app is on a phone; to give new installs a different list, add a new change.
//
// Each entry is [main category, "expense" or "income", [its sub-categories]].

export const STARTER_CATEGORIES = [
  ["Food & dining", "expense", ["Groceries", "Restaurants", "Street food", "Food delivery", "Cafes & coffee", "Snacks & sweets", "Drinks & bars"]],
  ["Transport", "expense", ["Auto & cab", "Fuel", "Metro & bus", "Trains", "Flights", "Parking & tolls", "Vehicle service"]],
  ["Housing", "expense", ["Rent", "Maintenance", "Repairs", "Deposit"]],
  ["Bills & utilities", "expense", ["Electricity", "Water", "Gas & LPG", "Mobile recharge", "Internet", "DTH & cable"]],
  ["Subscriptions", "expense", ["Video streaming", "Music streaming", "Cloud storage", "Software & apps", "News & magazines", "Gaming", "Learning apps"]],
  ["Shopping", "expense", ["Electronics", "Clothes & shoes", "Bags & accessories", "Home & kitchen", "Furniture & decor", "Stationery"]],
  ["Entertainment", "expense", ["Movies", "Concerts & events", "Games", "Hobbies", "Sports"]],
  ["Health", "expense", ["Medicines", "Doctor visits", "Lab tests", "Dental", "Eye care", "Health insurance", "Gym & fitness"]],
  ["Education", "expense", ["College fees", "Books", "Online courses", "Exam fees", "Coaching", "Language classes"]],
  ["Personal care", "expense", ["Salon & haircut", "Skincare", "Toiletries", "Laundry"]],
  ["Travel", "expense", ["Hotels & stays", "Sightseeing", "Visa & passport", "Travel insurance", "Local travel"]],
  ["Family & friends", "expense", ["Gifts", "Family support", "Celebrations", "Treating friends"]],
  ["Moving to Germany", "expense", ["University applications", "Visa fees", "Blocked account", "Flights", "Health insurance", "German course"]],
  ["Finance & fees", "expense", ["Bank charges", "Card fees", "Loan EMI", "Interest paid", "Insurance premiums"]],
  ["Donations", "expense", ["Religious", "Charity & NGOs", "Crowdfunding"]],
  ["Other", "expense", ["Cash withdrawal", "Miscellaneous"]],
  ["Income", "income", ["Salary", "Part-time job", "Stipend & scholarship", "Freelance", "Money from home", "Interest", "Refunds & cashback", "Gifts received", "Selling things"]],
];

/** Adds the starter list to an empty categories table (used by database change 2). */
export async function addStarterCategories(db) {
  for (const [name, type, subNames] of STARTER_CATEGORIES) {
    const main = await db.runAsync("INSERT INTO categories (name, type) VALUES (?, ?)", [name, type]);
    for (const subName of subNames) {
      await db.runAsync("INSERT INTO categories (parent_id, name, type) VALUES (?, ?, ?)", [
        main.lastInsertRowId,
        subName,
        type,
      ]);
    }
  }
}
