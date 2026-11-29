/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { MIGRATIONS } from "../db/migrations";
import { addPayment } from "../payments/paymentsDb";
import { applyRules, checkRule, cleanKeyword, containsWord, guessKeyword, matchRules } from "./rules";
import {
  addRule,
  countUncategorised,
  deleteRule,
  listRules,
  rememberCategory,
  sortUncategorised,
  updateRule,
} from "./rulesDb";
import { STARTER_RULES } from "./starterRules";

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db);
  return db;
}

// Small made-up rules for the matching tests (ids are pretend categories and methods).
const RULES = [
  { keyword: "SWIGGY", category_id: 4, category_type: "expense", payment_method_id: null, label: "Swiggy" },
  { keyword: "SWIGGY INSTAMART", category_id: 2, category_type: "expense", payment_method_id: null, label: "Swiggy Instamart" },
  { keyword: "OLA", category_id: 20, category_type: "expense", payment_method_id: null, label: "Ola" },
  { keyword: "UPI", category_id: null, category_type: null, payment_method_id: 2, label: null },
  { keyword: "REFUND", category_id: 108, category_type: "income", payment_method_id: null, label: null },
];

// --- Matching ---

test("words are matched whole, ignoring capital letters and punctuation", () => {
  expect(containsWord("UPI/DR/431034567890/swiggy/YESB", "SWIGGY")).toBe(true);
  expect(containsWord("UPI-OLA-Ride", "ola")).toBe(true);
  expect(containsWord("COCA COLA", "OLA")).toBe(false); // part of another word
  expect(containsWord("CARD PAYMENT DOMINO'S PIZZA", "DOMINOS")).toBe(true); // apostrophes don't matter
  expect(containsWord("UPI/SWIGGY  INSTAMART/x", "swiggy instamart")).toBe(true); // more than one word
});

test("the longest matching word wins, and the method is worked out on its own", () => {
  const instamart = matchRules("UPI/DR/123/SWIGGY INSTAMART/YESB", "expense", RULES);
  expect(instamart.category.keyword).toBe("SWIGGY INSTAMART");
  expect(instamart.method.keyword).toBe("UPI");
  expect(instamart.label.label).toBe("Swiggy Instamart");

  const swiggy = matchRules("UPI/DR/123/SWIGGY/YESB", "expense", RULES);
  expect(swiggy.category.keyword).toBe("SWIGGY");
});

test("a category is only given if it's for the payment's type (spending or income)", () => {
  // A Swiggy refund is money in: the spending category Food delivery doesn't fit it.
  const refund = matchRules("UPI/CR/SWIGGY REFUND", "income", RULES);
  expect(refund.category.keyword).toBe("REFUND");
  expect(matchRules("UPI/CR/SWIGGY", "income", RULES).category).toBeNull();
});

test("a description no rule knows gets nothing", () => {
  expect(matchRules("NEFT HOSTEL FEES", "expense", RULES)).toEqual({ category: null, method: null, label: null });
});

test("a statement payment gets the rules' category, method and name; the bank's text moves to the note", () => {
  const payment = { description: "UPI/DR/433045678901/SWIGGY/YESB/Food order", type: "expense", amount: 34800 };
  const sorted = applyRules(payment, RULES);
  expect(sorted).toMatchObject({
    category_id: 4,
    payment_method_id: 2,
    name: "Swiggy",
    note: "UPI/DR/433045678901/SWIGGY/YESB/Food order",
  });

  const unknown = applyRules({ description: "NEFT HOSTEL FEES", type: "expense", amount: 450000 }, RULES);
  expect(unknown).toMatchObject({ category_id: null, payment_method_id: null, name: "NEFT HOSTEL FEES", note: null });
});

// --- Guessing the word to remember ---

test.each([
  ["UPI/DR/430712345678/BLINKIT/YESB/Groceries", "BLINKIT"],
  ["POS 4211XXXXXX1234 NETFLIX.COM", "NETFLIX"],
  ["TO TRANSFER-UPI/ZOMATO/Food", "ZOMATO"],
  ["NEFT CR-STIPEND NOVEMBER-COLLEGE TRUST", "STIPEND"],
  ["Transfer in - Part-time tutoring", "TUTORING"], // everyday words are skipped
  ["UPI/DR/1234/Food order/Nov", ""], // only everyday words: nothing to guess
  ["UPI/DR/1234/5678", ""], // nothing that looks like a name
])("the word guessed from %j is %j", (description, word) => {
  expect(guessKeyword(description)).toBe(word);
});

// --- Checking a rule ---

test("a rule's word is tidied: capitals, extra spaces and punctuation don't matter", () => {
  expect(cleanKeyword("  swiggy   instamart ")).toBe("SWIGGY INSTAMART");
  expect(checkRule({ keyword: "cult.fit", categoryId: 3 }).rule.keyword).toBe("CULT FIT");
});

test.each([
  [{ keyword: "x", categoryId: 1 }, "at least 2"],
  [{ keyword: "A".repeat(41), categoryId: 1 }, "at most 40"],
  [{ keyword: "swiggy", categoryId: 1 }, "already a rule"],
  [{ keyword: "ZEPTO" }, "Choose a category, a payment method or a name"],
  [{ keyword: "ZEPTO", label: "x".repeat(101) }, "at most 100"],
])("the rule %j is refused (%s)", (input, message) => {
  expect(checkRule(input, [{ id: 1, keyword: "SWIGGY" }]).error).toMatch(message);
});

test("keeping a rule's own word while changing it isn't a clash", () => {
  expect(checkRule({ keyword: "Swiggy", label: "Swiggy" }, [{ id: 1, keyword: "SWIGGY" }], 1).rule.keyword).toBe("SWIGGY");
});

// --- The starter rules and the database ---

test("a new phone gets every starter rule, each pointing to a real category or method", async () => {
  const db = await newDatabase();
  const rules = await listRules(db);

  expect(rules).toHaveLength(STARTER_RULES.length);
  const swiggy = rules.find((rule) => rule.keyword === "SWIGGY");
  expect(swiggy).toMatchObject({ category_name: "Food delivery", category_parent_name: "Food & dining", label: "Swiggy" });
  expect(rules.find((rule) => rule.keyword === "UPI")).toMatchObject({ method_name: "UPI", category_id: null });
  expect(rules.every((rule) => rule.category_id !== null || rule.payment_method_id !== null)).toBe(true);
});

test("upgrading from version 8 keeps every payment and adds the starter rules", async () => {
  const db = await openMemoryDatabase();
  await migrate(db, MIGRATIONS.slice(0, 8)); // a phone still on version 8
  await db.runAsync(
    "INSERT INTO payments (type, name, amount_minor, currency, payment_date) VALUES ('expense', 'Chai', 6000, 'INR', '2026-11-30')"
  );

  await migrate(db);

  expect((await db.getFirstAsync("SELECT COUNT(*) AS n FROM payments")).n).toBe(1);
  expect(await listRules(db)).toHaveLength(STARTER_RULES.length);
});

test("a starter rule whose category was renamed before the upgrade is left out", async () => {
  const db = await openMemoryDatabase();
  await migrate(db, MIGRATIONS.slice(0, 8));
  await db.runAsync("UPDATE categories SET name = 'Takeaway' WHERE name = 'Food delivery'");

  await migrate(db);

  const words = (await listRules(db)).map((rule) => rule.keyword);
  expect(words).not.toContain("SWIGGY");
  expect(words).toContain("BLINKIT");
});

test("rules can be added, changed and deleted; a second rule with the same word is refused", async () => {
  const db = await newDatabase();
  const { id } = await addRule(db, { keyword: "hostel mess", categoryId: 1, label: "Hostel mess" });
  expect((await addRule(db, { keyword: "HOSTEL  MESS", categoryId: 1 })).error).toMatch("already a rule");

  expect(await updateRule(db, id, { keyword: "hostel mess", categoryId: 1, label: "Mess fee" })).toEqual({});
  expect((await listRules(db)).find((rule) => rule.id === id).label).toBe("Mess fee");

  await deleteRule(db, id);
  expect((await listRules(db)).some((rule) => rule.id === id)).toBe(false);
});

test("deleting a category keeps its rules, which just forget the category", async () => {
  const db = await newDatabase();
  const { id: categoryId } = await db.runAsync("INSERT INTO categories (name, type) VALUES ('Pets', 'expense')").then((r) => ({ id: r.lastInsertRowId }));
  await addRule(db, { keyword: "SUPERTAILS", categoryId, label: "Supertails" });

  await db.runAsync("DELETE FROM categories WHERE id = ?", [categoryId]);

  expect((await listRules(db)).find((rule) => rule.keyword === "SUPERTAILS")).toMatchObject({ category_id: null, label: "Supertails" });
});

test("'always put this word here' adds a rule, or changes the category of the one there", async () => {
  const db = await newDatabase();
  const swiggy = (await listRules(db)).find((rule) => rule.keyword === "SWIGGY");

  await rememberCategory(db, "swiggy", 7);
  expect((await listRules(db)).find((rule) => rule.id === swiggy.id)).toMatchObject({ category_id: 7, label: "Swiggy" });

  const { id } = await rememberCategory(db, "HOSTEL", 9);
  expect((await listRules(db)).find((rule) => rule.id === id)).toMatchObject({ keyword: "HOSTEL", category_id: 9 });
});

// --- Sorting payments that have no category ---

function payment(changes) {
  return {
    type: "expense", name: "x", amount_minor: 10000, currency: "INR", payment_date: "2026-11-30",
    note: null, category_id: null, payment_method_id: null, tags: [], ...changes,
  };
}

test("sorting fills only empty categories and methods, matching the name and the note", async () => {
  const db = await newDatabase();
  const rules = await listRules(db);
  const groceries = rules.find((rule) => rule.keyword === "BLINKIT").category_id;
  const shopping = rules.find((rule) => rule.keyword === "AMAZON").category_id;
  await addPayment(db, payment({ name: "UPI/DR/1/BLINKIT/YESB/Groceries" })); // bank text as the name
  await addPayment(db, payment({ name: "Groceries", note: "UPI/DR/2/ZEPTO/YESB" })); // bank text in the note
  await addPayment(db, payment({ name: "UPI/DR/3/AMAZON", category_id: groceries })); // you chose a category
  await addPayment(db, payment({ name: "Dinner with friends" })); // no rule knows it
  expect(await countUncategorised(db)).toBe(3);

  const result = await sortUncategorised(db);

  const rows = await db.getAllAsync("SELECT name, category_id, payment_method_id FROM payments ORDER BY id");
  expect(rows[0].category_id).toBe(groceries);
  expect(rows[1].category_id).toBe(groceries);
  expect(rows[2].category_id).toBe(groceries); // not changed to Shopping
  expect(rows[2].category_id).not.toBe(shopping);
  expect(rows[3].category_id).toBeNull();
  expect(rows.slice(0, 3).every((row) => row.payment_method_id !== null)).toBe(true); // UPI found in all three
  expect(result).toEqual({ categorised: 2, methods: 3 });
  expect(rows.map((row) => row.name)).toEqual([
    "UPI/DR/1/BLINKIT/YESB/Groceries", "Groceries", "UPI/DR/3/AMAZON", "Dinner with friends",
  ]); // names are never changed
});

test("sorting again changes nothing", async () => {
  const db = await newDatabase();
  await addPayment(db, payment({ name: "UPI/DR/1/BLINKIT/YESB" }));
  await sortUncategorised(db);
  expect(await sortUncategorised(db)).toEqual({ categorised: 0, methods: 0 });
});

test("no word appears twice in the starter rules", () => {
  const words = STARTER_RULES.map(([keyword]) => cleanKeyword(keyword));
  expect(new Set(words).size).toBe(words.length);
});
