/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import {
  addPayment,
  countPayments,
  deleteAllPayments,
  deletePayment,
  getPayment,
  listPayments,
  NO_METHOD,
  paymentMonthRange,
  NO_TAGS,
  UNCATEGORISED,
  updatePayment,
} from "./paymentsDb";
import { loadSamplePayments, samplePayments } from "./samplePayments";

const TODAY = "2026-11-29";

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db);
  return db;
}

const swiggy = {
  type: "expense",
  name: "Swiggy order",
  amount_minor: 24950,
  currency: "INR",
  payment_date: "2026-11-27",
  payment_time: null,
  note: null,
  category_id: null,
  payment_method_id: null,
};

// What getPayment and listPayments add for a payment with no category and no method,
// that's your own (for nobody else, so no reminder either).
const noNames = {
  category_name: null,
  category_type: null,
  category_parent_name: null,
  method_name: null,
  recurring_payment_id: null,
  person_id: null,
  person_name: null,
  remind_on: null,
  tags: [],
};

test("a saved payment comes back exactly as it was saved", async () => {
  const db = await newDatabase();

  const id = await addPayment(db, swiggy);

  const saved = await db.getFirstAsync(
    "SELECT type, name, amount_minor, currency, payment_date, payment_time, note, category_id, payment_method_id FROM payments WHERE id = ?",
    [id]
  );
  expect(saved).toEqual(swiggy);
});

test("each payment gets its own id, and the count goes up", async () => {
  const db = await newDatabase();

  const first = await addPayment(db, swiggy);
  const second = await addPayment(db, { ...swiggy, name: "Zomato order" });

  expect(second).not.toBe(first);
  expect(await countPayments(db)).toBe(2);
});

test("deleting all payments empties the table", async () => {
  const db = await newDatabase();
  await addPayment(db, swiggy);

  await deleteAllPayments(db);

  expect(await countPayments(db)).toBe(0);
});

test("the month pickers know the months of the first and last payment", async () => {
  const db = await newDatabase();
  expect(await paymentMonthRange(db)).toBeNull(); // nothing saved yet

  await addPayment(db, { ...swiggy, payment_date: "2026-06-15" });
  await addPayment(db, { ...swiggy, payment_date: "2027-01-02" }); // added ahead of time
  await addPayment(db, swiggy);

  expect(await paymentMonthRange(db)).toEqual({ first: "2026-06", last: "2027-01" });
});

// --- The preview's sample data ---

test("every sample payment passes the database's own rules", async () => {
  const db = await newDatabase();

  const { payments } = await loadSamplePayments(db, TODAY);

  expect(await countPayments(db)).toBe(payments);
  // The one-off samples, plus the past payments the sample recurring payments added.
  expect(payments).toBeGreaterThan(samplePayments(TODAY).length);
});

test("sample payments cover about three months up to today, never the future", () => {
  const dates = samplePayments(TODAY).map((payment) => payment.payment_date);
  expect(dates.every((date) => date <= TODAY)).toBe(true);
  expect(dates).toContain(TODAY);
  expect(dates.some((date) => date < "2026-09-15")).toBe(true);
});

test("sample payments include both income and expenses, all in rupees", () => {
  const payments = samplePayments(TODAY);
  expect(new Set(payments.map((payment) => payment.type))).toEqual(new Set(["income", "expense"]));
  expect(payments.every((payment) => payment.currency === "INR")).toBe(true);
});

// --- Listing a month, with search ---

/** The names of the payments listPayments finds, in the order it gives them. */
async function names(db, query) {
  return (await listPayments(db, query)).map((payment) => payment.name);
}

test("a month includes its first and last day, and nothing from the months around it", async () => {
  const db = await newDatabase();
  for (const [name, date] of [
    ["Last day of January", "2028-01-31"],
    ["First of February", "2028-02-01"],
    ["Leap day", "2028-02-29"],
    ["First of March", "2028-03-01"],
  ]) {
    await addPayment(db, { ...swiggy, name, payment_date: date });
  }

  expect(await names(db, { month: "2028-02" })).toEqual(["Leap day", "First of February"]);
});

test("December and January are kept apart across the new year", async () => {
  const db = await newDatabase();
  await addPayment(db, { ...swiggy, name: "New Year's Eve", payment_date: "2026-12-31" });
  await addPayment(db, { ...swiggy, name: "New Year's Day", payment_date: "2027-01-01" });

  expect(await names(db, { month: "2026-12" })).toEqual(["New Year's Eve"]);
  expect(await names(db, { month: "2027-01" })).toEqual(["New Year's Day"]);
});

test("newest day first; on the same day, the one added last first", async () => {
  const db = await newDatabase();
  await addPayment(db, { ...swiggy, name: "Older", payment_date: "2026-11-20" });
  await addPayment(db, { ...swiggy, name: "Morning", payment_date: "2026-11-27" });
  await addPayment(db, { ...swiggy, name: "Evening", payment_date: "2026-11-27" });

  expect(await names(db, { month: "2026-11" })).toEqual(["Evening", "Morning", "Older"]);
});

test("search ignores upper and lower case, and looks in notes too", async () => {
  const db = await newDatabase();
  await addPayment(db, { ...swiggy, name: "Swiggy order" });
  await addPayment(db, { ...swiggy, name: "Dinner", note: "via SWIGGY" });
  await addPayment(db, { ...swiggy, name: "Metro card" });

  expect(await names(db, { month: "2026-11", search: "swig" })).toEqual(["Dinner", "Swiggy order"]);
});

test("an empty search (or only spaces) shows everything", async () => {
  const db = await newDatabase();
  await addPayment(db, swiggy);
  await addPayment(db, { ...swiggy, name: "Metro card" });

  expect(await names(db, { month: "2026-11", search: "   " })).toHaveLength(2);
});

test.each([
  ["%", "50% off deal"],
  ["_", "file_name"],
  ["\\", "Notes in C:\\college"],
])("a typed %j is searched for as itself, not as a wildcard", async (search, match) => {
  const db = await newDatabase();
  await addPayment(db, { ...swiggy, name: match });
  await addPayment(db, { ...swiggy, name: "Metro card" });

  expect(await names(db, { month: "2026-11", search })).toEqual([match]);
});

// --- Getting, changing and deleting one payment ---

test("one payment can be fetched by its id; a missing one gives null", async () => {
  const db = await newDatabase();
  const id = await addPayment(db, swiggy);

  expect(await getPayment(db, id)).toEqual({ id, ...swiggy, ...noNames });
  expect(await getPayment(db, id + 100)).toBeNull();
});

test("changing a payment updates it and its last-changed time, and nothing else", async () => {
  const db = await newDatabase();
  const id = await addPayment(db, swiggy);
  const otherId = await addPayment(db, { ...swiggy, name: "Metro card" });
  // Pretend both were last changed long ago, so a new time is easy to spot.
  await db.runAsync("UPDATE payments SET updated_at = '2020-01-01 00:00:00'");

  const changed = await updatePayment(db, id, { ...swiggy, name: "Zomato order", amount_minor: 31500, note: "Late" });

  expect(changed).toBe(true);
  expect(await getPayment(db, id)).toEqual({ id, ...swiggy, ...noNames, name: "Zomato order", amount_minor: 31500, note: "Late" });
  const times = await db.getAllAsync("SELECT id, updated_at FROM payments ORDER BY id");
  expect(times[0].updated_at > "2020-01-01 00:00:00").toBe(true);
  expect(times[1]).toEqual({ id: otherId, updated_at: "2020-01-01 00:00:00" });
});

test("changing a payment that doesn't exist changes nothing", async () => {
  const db = await newDatabase();

  expect(await updatePayment(db, 999, swiggy)).toBe(false);
  expect(await countPayments(db)).toBe(0);
});

test("deleting a payment removes only that one", async () => {
  const db = await newDatabase();
  const id = await addPayment(db, swiggy);
  await addPayment(db, { ...swiggy, name: "Metro card" });

  expect(await deletePayment(db, id)).toBe(true);
  expect(await names(db, { month: "2026-11" })).toEqual(["Metro card"]);
  expect(await deletePayment(db, id)).toBe(false); // already gone
});
// --- Categories on payments ---

async function categoryId(db, name, parentName = null) {
  const row = parentName
    ? await db.getFirstAsync(
        "SELECT c.id FROM categories c JOIN categories p ON p.id = c.parent_id WHERE c.name = ? AND p.name = ?",
        [name, parentName]
      )
    : await db.getFirstAsync("SELECT id FROM categories WHERE name = ? AND parent_id IS NULL", [name]);
  return row.id;
}

test("a payment's category is saved, and comes back with its names", async () => {
  const db = await newDatabase();
  const delivery = await categoryId(db, "Food delivery", "Food & dining");

  const id = await addPayment(db, { ...swiggy, category_id: delivery });

  expect(await getPayment(db, id)).toMatchObject({
    category_id: delivery,
    category_name: "Food delivery",
    category_type: "expense",
    category_parent_name: "Food & dining",
  });
});

test("a category can be changed, or removed (Uncategorised)", async () => {
  const db = await newDatabase();
  const delivery = await categoryId(db, "Food delivery", "Food & dining");
  const restaurants = await categoryId(db, "Restaurants", "Food & dining");
  const id = await addPayment(db, { ...swiggy, category_id: delivery });

  await updatePayment(db, id, { ...swiggy, category_id: restaurants });
  expect((await getPayment(db, id)).category_name).toBe("Restaurants");

  await updatePayment(db, id, { ...swiggy, category_id: null });
  expect(await getPayment(db, id)).toMatchObject(noNames);
});

test("filtering by a main category includes its sub-categories; a sub-category shows only itself", async () => {
  const db = await newDatabase();
  const food = await categoryId(db, "Food & dining");
  const delivery = await categoryId(db, "Food delivery", "Food & dining");
  await addPayment(db, { ...swiggy, name: "Mess fee", category_id: food });
  await addPayment(db, { ...swiggy, name: "Swiggy order", category_id: delivery });
  await addPayment(db, { ...swiggy, name: "Groceries", category_id: await categoryId(db, "Groceries", "Food & dining") });
  await addPayment(db, { ...swiggy, name: "Metro card", category_id: await categoryId(db, "Metro & bus", "Transport") });
  await addPayment(db, { ...swiggy, name: "Photocopies" });

  expect(await names(db, { month: "2026-11", categoryId: food })).toEqual(["Groceries", "Swiggy order", "Mess fee"]);
  expect(await names(db, { month: "2026-11", categoryId: delivery })).toEqual(["Swiggy order"]);
  expect(await names(db, { month: "2026-11", categoryId: UNCATEGORISED })).toEqual(["Photocopies"]);
});

test("the category filter works together with the month and the search", async () => {
  const db = await newDatabase();
  const delivery = await categoryId(db, "Food delivery", "Food & dining");
  await addPayment(db, { ...swiggy, name: "Swiggy order", category_id: delivery });
  await addPayment(db, { ...swiggy, name: "Zomato order", category_id: delivery });
  await addPayment(db, { ...swiggy, name: "Swiggy Instamart", category_id: await categoryId(db, "Groceries", "Food & dining") });
  await addPayment(db, { ...swiggy, name: "Swiggy in October", payment_date: "2026-10-30", category_id: delivery });

  expect(await names(db, { month: "2026-11", search: "swiggy", categoryId: delivery })).toEqual(["Swiggy order"]);
});

test("sample payments get their categories, and one is left Uncategorised", async () => {
  const db = await newDatabase();
  await loadSamplePayments(db, TODAY);

  const rows = await listPayments(db, { month: "2026-11" });
  const swiggyOrder = rows.find((payment) => payment.name === "Swiggy order");
  expect(swiggyOrder).toMatchObject({ category_parent_name: "Food & dining", category_name: "Food delivery" });
  // Of your own payments (a payback from Mom has no category on purpose).
  const uncategorised = await db.getAllAsync(
    "SELECT DISTINCT name FROM payments WHERE category_id IS NULL AND person_id IS NULL"
  );
  expect(uncategorised).toEqual([{ name: "Photocopies and print-outs" }]);
});

test("every sample payment's category type matches the payment", async () => {
  const db = await newDatabase();
  await loadSamplePayments(db, TODAY);

  const mismatched = await db.getFirstAsync(
    "SELECT COUNT(*) AS n FROM payments p JOIN categories c ON c.id = p.category_id WHERE c.type <> p.type"
  );
  expect(mismatched.n).toBe(0);
});
// --- Payment methods on payments ---

async function methodId(db, name) {
  return (await db.getFirstAsync("SELECT id FROM payment_methods WHERE name = ?", [name])).id;
}

test("a payment's method is saved, changed and removed, and comes back with its name", async () => {
  const db = await newDatabase();
  const upi = await methodId(db, "UPI");

  const id = await addPayment(db, { ...swiggy, payment_method_id: upi });
  expect(await getPayment(db, id)).toMatchObject({ payment_method_id: upi, method_name: "UPI" });

  await updatePayment(db, id, { ...swiggy, payment_method_id: await methodId(db, "Cash") });
  expect((await getPayment(db, id)).method_name).toBe("Cash");

  await updatePayment(db, id, { ...swiggy, payment_method_id: null });
  expect(await getPayment(db, id)).toMatchObject({ payment_method_id: null, method_name: null });
});

test("filtering by method, or by no method, works together with the other filters", async () => {
  const db = await newDatabase();
  const upi = await methodId(db, "UPI");
  const delivery = (await db.getFirstAsync("SELECT id FROM categories WHERE name = 'Food delivery'")).id;
  await addPayment(db, { ...swiggy, name: "Swiggy by UPI", category_id: delivery, payment_method_id: upi });
  await addPayment(db, { ...swiggy, name: "Swiggy by cash", category_id: delivery, payment_method_id: await methodId(db, "Cash") });
  await addPayment(db, { ...swiggy, name: "Metro by UPI", payment_method_id: upi });
  await addPayment(db, { ...swiggy, name: "Photocopies" });

  expect(await names(db, { month: "2026-11", methodId: upi })).toEqual(["Metro by UPI", "Swiggy by UPI"]);
  expect(await names(db, { month: "2026-11", methodId: NO_METHOD })).toEqual(["Photocopies"]);
  expect(await names(db, { month: "2026-11", methodId: upi, categoryId: delivery })).toEqual(["Swiggy by UPI"]);
});

test("sample payments get their methods, and one has none", async () => {
  const db = await newDatabase();
  await loadSamplePayments(db, TODAY);

  const swiggyOrder = (await listPayments(db, { month: "2026-11" })).find((payment) => payment.name === "Swiggy order");
  expect(swiggyOrder.method_name).toBe("UPI");
  const withoutMethod = await db.getAllAsync("SELECT DISTINCT name FROM payments WHERE payment_method_id IS NULL");
  expect(withoutMethod).toEqual([{ name: "Photocopies and print-outs" }]);
});
// --- Tags on payments ---

async function tagId(db, name) {
  return (await db.getFirstAsync("SELECT id FROM tags WHERE name = ?", [name])).id;
}

test("a payment's tags are saved with it and come back A to Z", async () => {
  const db = await newDatabase();

  const id = await addPayment(db, { ...swiggy, tags: ["goa", "friends"] });

  expect((await getPayment(db, id)).tags).toEqual(["friends", "goa"]);
  expect((await listPayments(db, { month: "2026-11" }))[0].tags).toEqual(["friends", "goa"]);
});

test("changing a payment replaces its tags", async () => {
  const db = await newDatabase();
  const id = await addPayment(db, { ...swiggy, tags: ["goa", "friends"] });

  await updatePayment(db, id, { ...swiggy, tags: ["exam-week"] });

  expect((await getPayment(db, id)).tags).toEqual(["exam-week"]);
});

test("if saving a tag fails, the payment isn't saved either", async () => {
  const db = await newDatabase();

  // "FRIENDS" breaks the database's lowercase rule, so the whole save is undone.
  await expect(addPayment(db, { ...swiggy, tags: ["FRIENDS"] })).rejects.toThrow();

  expect(await countPayments(db)).toBe(0);
});

test("filtering by a tag, or by no tags, works together with the other filters", async () => {
  const db = await newDatabase();
  await addPayment(db, { ...swiggy, name: "Swiggy with friends", tags: ["friends"] });
  await addPayment(db, { ...swiggy, name: "Movie with friends", tags: ["friends", "weekend"] });
  await addPayment(db, { ...swiggy, name: "Swiggy alone" });

  const friends = await tagId(db, "friends");
  expect(await names(db, { month: "2026-11", tagId: friends })).toEqual(["Movie with friends", "Swiggy with friends"]);
  expect(await names(db, { month: "2026-11", tagId: NO_TAGS })).toEqual(["Swiggy alone"]);
  expect(await names(db, { month: "2026-11", tagId: friends, search: "swiggy" })).toEqual(["Swiggy with friends"]);
});

test("deleting a payment keeps its tags for other payments", async () => {
  const db = await newDatabase();
  const id = await addPayment(db, { ...swiggy, tags: ["friends"] });
  const other = await addPayment(db, { ...swiggy, tags: ["friends"] });

  await deletePayment(db, id);

  expect((await getPayment(db, other)).tags).toEqual(["friends"]);
});

test("sample payments get their tags", async () => {
  const db = await newDatabase();
  await loadSamplePayments(db, TODAY);

  const rows = await listPayments(db, { month: "2026-11" });
  expect(rows.find((payment) => payment.note === "Biryani with roommates").tags).toEqual(["friends"]);
  expect(rows.find((payment) => payment.name === "Movie tickets").tags).toEqual(["friends", "weekend"]);
});
test("sample recurring payments add their past payments, marked as repeating", async () => {
  const db = await newDatabase();
  await loadSamplePayments(db, TODAY);

  const netflix = await db.getAllAsync(
    "SELECT payment_date, recurring_payment_id FROM payments WHERE name = 'Netflix' ORDER BY payment_date"
  );
  expect(netflix.map((payment) => payment.payment_date)).toEqual(["2026-09-05", "2026-10-05", "2026-11-05"]);
  expect(netflix.every((payment) => payment.recurring_payment_id !== null)).toBe(true);
  expect((await listPayments(db, { month: "2026-11", search: "netflix" }))[0].recurring_payment_id).not.toBeNull();
});
test("one sample recurring payment is paused and one is cancelled", async () => {
  const db = await newDatabase();
  await loadSamplePayments(db, TODAY);

  const states = await db.getAllAsync(
    "SELECT name, status FROM recurring_payments WHERE status <> 'active' ORDER BY name"
  );
  expect(states).toEqual([
    { name: "Disney+ Hotstar", status: "cancelled" },
    { name: "Gym membership", status: "paused" },
  ]);
});
// --- Times ---

test("a payment's time is saved and read back, and can be changed", async () => {
  const db = await newDatabase();
  const id = await addPayment(db, { ...swiggy, payment_time: "13:45" });
  expect((await getPayment(db, id)).payment_time).toBe("13:45");

  await updatePayment(db, id, { ...swiggy, payment_time: "08:05" });
  expect((await getPayment(db, id)).payment_time).toBe("08:05");
});

test("within a day, the latest time comes first, and payments with no time come last", async () => {
  const db = await newDatabase();
  await addPayment(db, { ...swiggy, name: "No time" });
  await addPayment(db, { ...swiggy, name: "Breakfast", payment_time: "08:30" });
  await addPayment(db, { ...swiggy, name: "Dinner", payment_time: "21:10" });
  await addPayment(db, { ...swiggy, name: "Lunch", payment_time: "13:00" });
  await addPayment(db, { ...swiggy, name: "Next day", payment_date: "2026-11-28", payment_time: "07:00" });

  expect(await names(db, { month: "2026-11" })).toEqual(["Next day", "Dinner", "Lunch", "Breakfast", "No time"]);
});
