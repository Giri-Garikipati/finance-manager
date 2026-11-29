// The sorting rules a new phone starts with: common Indian names seen on bank statements.
// Database change 9 adds them once. After that they're yours: change or delete any of them
// in Settings → Bank statements → Sorting rules.
//
// [word, category as [main, sub] or [main] (or null), payment method (or null), shown as (or null)]
export const STARTER_RULES = [
  // Food & dining
  ["SWIGGY INSTAMART", ["Food & dining", "Groceries"], null, "Swiggy Instamart"],
  ["INSTAMART", ["Food & dining", "Groceries"], null, "Swiggy Instamart"],
  ["SWIGGY", ["Food & dining", "Food delivery"], null, "Swiggy"],
  ["ZOMATO", ["Food & dining", "Food delivery"], null, "Zomato"],
  ["BLINKIT", ["Food & dining", "Groceries"], null, "Blinkit"],
  ["ZEPTO", ["Food & dining", "Groceries"], null, "Zepto"],
  ["BIGBASKET", ["Food & dining", "Groceries"], null, "BigBasket"],
  ["DMART", ["Food & dining", "Groceries"], null, "DMart"],
  ["JIOMART", ["Food & dining", "Groceries"], null, "JioMart"],
  ["STARBUCKS", ["Food & dining", "Cafes & coffee"], null, "Starbucks"],
  ["CHAI POINT", ["Food & dining", "Cafes & coffee"], null, "Chai Point"],
  ["CAFE COFFEE DAY", ["Food & dining", "Cafes & coffee"], null, "Cafe Coffee Day"],
  ["DOMINOS", ["Food & dining", "Restaurants"], null, "Domino's"],
  ["MCDONALDS", ["Food & dining", "Restaurants"], null, "McDonald's"],
  ["KFC", ["Food & dining", "Restaurants"], null, "KFC"],
  ["PIZZA HUT", ["Food & dining", "Restaurants"], null, "Pizza Hut"],
  // Transport
  ["UBER", ["Transport", "Auto & cab"], null, "Uber"],
  ["OLA", ["Transport", "Auto & cab"], null, "Ola"],
  ["RAPIDO", ["Transport", "Auto & cab"], null, "Rapido"],
  ["NAMMA YATRI", ["Transport", "Auto & cab"], null, "Namma Yatri"],
  ["METRO", ["Transport", "Metro & bus"], null, "Metro"],
  ["IRCTC", ["Transport", "Trains"], null, "IRCTC"],
  ["INDIGO", ["Transport", "Flights"], null, "IndiGo"],
  ["AIR INDIA", ["Transport", "Flights"], null, "Air India"],
  ["FASTAG", ["Transport", "Parking & tolls"], null, "FASTag"],
  // Shopping
  ["AMAZON", ["Shopping"], null, "Amazon"],
  ["FLIPKART", ["Shopping"], null, "Flipkart"],
  ["MEESHO", ["Shopping"], null, "Meesho"],
  ["MYNTRA", ["Shopping", "Clothes & shoes"], null, "Myntra"],
  ["AJIO", ["Shopping", "Clothes & shoes"], null, "AJIO"],
  ["CROMA", ["Shopping", "Electronics"], null, "Croma"],
  ["NYKAA", ["Personal care", "Skincare"], null, "Nykaa"],
  // Subscriptions and entertainment
  ["NETFLIX", ["Subscriptions", "Video streaming"], null, "Netflix"],
  ["HOTSTAR", ["Subscriptions", "Video streaming"], null, "Disney+ Hotstar"],
  ["PRIME VIDEO", ["Subscriptions", "Video streaming"], null, "Prime Video"],
  ["SPOTIFY", ["Subscriptions", "Music streaming"], null, "Spotify"],
  ["GOOGLE ONE", ["Subscriptions", "Cloud storage"], null, "Google One"],
  ["ICLOUD", ["Subscriptions", "Cloud storage"], null, "iCloud"],
  ["BOOKMYSHOW", ["Entertainment", "Movies"], null, "BookMyShow"],
  ["PVR", ["Entertainment", "Movies"], null, "PVR"],
  // Bills
  ["JIO", ["Bills & utilities", "Mobile recharge"], null, "Jio"],
  ["AIRTEL", ["Bills & utilities", "Mobile recharge"], null, "Airtel"],
  ["VODAFONE", ["Bills & utilities", "Mobile recharge"], null, "Vi"],
  // Health and learning
  ["PHARMEASY", ["Health", "Medicines"], null, "PharmEasy"],
  ["NETMEDS", ["Health", "Medicines"], null, "Netmeds"],
  ["1MG", ["Health", "Medicines"], null, "Tata 1mg"],
  ["APOLLO", ["Health", "Medicines"], null, "Apollo"],
  ["CULTFIT", ["Health", "Gym & fitness"], null, "Cult.fit"],
  ["CULT FIT", ["Health", "Gym & fitness"], null, "Cult.fit"],
  ["UDEMY", ["Education", "Online courses"], null, "Udemy"],
  ["COURSERA", ["Education", "Online courses"], null, "Coursera"],
  // Money in
  ["SALARY", ["Income", "Salary"], null, null],
  ["STIPEND", ["Income", "Stipend & scholarship"], null, null],
  ["REFUND", ["Income", "Refunds & cashback"], null, null],
  ["CASHBACK", ["Income", "Refunds & cashback"], null, null],
  // How it was paid
  ["UPI", null, "UPI", null],
  ["POS", null, "Debit card", null],
  ["DEBIT CARD", null, "Debit card", null],
  ["ATM", ["Other", "Cash withdrawal"], "Cash", "Cash withdrawal"],
  ["NEFT", null, "Bank transfer", null],
  ["IMPS", null, "Bank transfer", null],
  ["RTGS", null, "Bank transfer", null],
];

/**
 * Adds the starter rules (used by database change 9). A rule whose category or payment
 * method isn't on the phone any more (renamed or deleted) is left out.
 */
export async function addStarterRules(db) {
  for (const [keyword, path, methodName, label] of STARTER_RULES) {
    let categoryId = null;
    if (path) {
      const [main, sub] = path;
      const row = sub
        ? await db.getFirstAsync(
            "SELECT c.id FROM categories c JOIN categories p ON p.id = c.parent_id WHERE c.name = ? AND p.name = ?",
            [sub, main]
          )
        : await db.getFirstAsync("SELECT id FROM categories WHERE name = ? AND parent_id IS NULL", [main]);
      if (!row) continue;
      categoryId = row.id;
    }
    let methodId = null;
    if (methodName) {
      const row = await db.getFirstAsync("SELECT id FROM payment_methods WHERE name = ?", [methodName]);
      if (!row) continue;
      methodId = row.id;
    }
    await db.runAsync(
      "INSERT INTO sorting_rules (keyword, category_id, payment_method_id, label) VALUES (?, ?, ?, ?)",
      [keyword, categoryId, methodId, label]
    );
  }
}
