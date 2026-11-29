/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { addCategory, deleteCategory, listCategories, renameCategory } from "./categoriesDb";
import { categoryLabel, groupCategories, searchCategories, sortByUse } from "./tree";
import { CATEGORY_NAME_MAX, checkCategoryName } from "./validateCategory";

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db); // includes the starter list
  return db;
}

async function idOf(db, name, parentName = null) {
  const row = parentName
    ? await db.getFirstAsync(
        "SELECT c.id FROM categories c JOIN categories p ON p.id = c.parent_id WHERE c.name = ? AND p.name = ?",
        [name, parentName]
      )
    : await db.getFirstAsync("SELECT id FROM categories WHERE name = ? AND parent_id IS NULL", [name]);
  return row.id;
}

// --- Name rules ---

const siblings = [
  { id: 1, name: "Groceries" },
  { id: 2, name: "Street food" },
];

test("a new name is cleaned up and accepted", () => {
  expect(checkCategoryName("  Momos  ", siblings)).toEqual({ name: "Momos" });
});

test.each([
  ["", "empty"],
  ["   ", "only spaces"],
  ["a".repeat(CATEGORY_NAME_MAX + 1), "too long"],
  ["street FOOD", "already used (capital letters don't count)"],
  ["  Groceries  ", "already used (spaces around it don't count)"],
])("%j is refused: %s", (name) => {
  expect(checkCategoryName(name, siblings).error).toEqual(expect.any(String));
});

test("keeping a category's own name while renaming it isn't a clash", () => {
  expect(checkCategoryName("Street Food", siblings, 2)).toEqual({ name: "Street Food" });
});

// --- Adding ---

test("a new main category is added at the end with its type", async () => {
  const db = await newDatabase();

  const { id } = await addCategory(db, { name: "Pets", type: "expense" });

  const all = await listCategories(db);
  expect(all[all.length - 1]).toMatchObject({ id, name: "Pets", type: "expense", parent_id: null });
});

test("a sub-category gets its main category's type", async () => {
  const db = await newDatabase();
  const income = await idOf(db, "Income");

  const { id } = await addCategory(db, { name: "Prize money", type: "expense", parentId: income });

  const added = (await listCategories(db)).find((category) => category.id === id);
  expect(added).toMatchObject({ name: "Prize money", type: "income", parent_id: income, parent_name: "Income" });
});

test("a sub-category can't have sub-categories of its own", async () => {
  const db = await newDatabase();
  const streetFood = await idOf(db, "Street food", "Food & dining");

  expect((await addCategory(db, { name: "Momos", parentId: streetFood })).error).toMatch(/sub-categories/);
});

test("the same name can't be used twice at one level, but can under different main categories", async () => {
  const db = await newDatabase();
  const food = await idOf(db, "Food & dining");
  const germany = await idOf(db, "Moving to Germany");

  expect((await addCategory(db, { name: "groceries", parentId: food })).error).toEqual(expect.any(String));
  expect((await addCategory(db, { name: "TRANSPORT", type: "expense" })).error).toEqual(expect.any(String));
  // "Flights" is already in Transport and in Moving to Germany; "Groceries" can go in Germany too.
  expect(await addCategory(db, { name: "Groceries", parentId: germany })).toEqual({ id: expect.any(Number) });
});

test("a main category needs a type", async () => {
  const db = await newDatabase();
  expect((await addCategory(db, { name: "Pets" })).error).toEqual(expect.any(String));
});

// --- Renaming ---

test("renaming a category changes the name every payment shows", async () => {
  const db = await newDatabase();
  const delivery = await idOf(db, "Food delivery", "Food & dining");
  await db.runAsync(
    "INSERT INTO payments (type, name, amount_minor, currency, payment_date, category_id) VALUES ('expense', 'Swiggy order', 24950, 'INR', '2026-11-27', ?)",
    [delivery]
  );

  expect(await renameCategory(db, delivery, "Swiggy & Zomato")).toEqual({});

  const row = await db.getFirstAsync(
    "SELECT c.name FROM payments p JOIN categories c ON c.id = p.category_id WHERE p.name = 'Swiggy order'"
  );
  expect(row.name).toBe("Swiggy & Zomato");
});

test("renaming to a name already used at that level is refused", async () => {
  const db = await newDatabase();
  const delivery = await idOf(db, "Food delivery", "Food & dining");

  expect((await renameCategory(db, delivery, "Restaurants")).error).toEqual(expect.any(String));
});

// --- Deleting ---

test("deleting a category keeps its payments, which become Uncategorised", async () => {
  const db = await newDatabase();
  const delivery = await idOf(db, "Food delivery", "Food & dining");
  await db.runAsync(
    "INSERT INTO payments (type, name, amount_minor, currency, payment_date, category_id) VALUES ('expense', 'Swiggy order', 24950, 'INR', '2026-11-27', ?)",
    [delivery]
  );

  expect(await deleteCategory(db, delivery)).toEqual({});

  expect(await db.getFirstAsync("SELECT name, category_id FROM payments")).toEqual({
    name: "Swiggy order",
    category_id: null,
  });
});

test("a main category with sub-categories is refused, saying how many to delete first", async () => {
  const db = await newDatabase();

  const result = await deleteCategory(db, await idOf(db, "Food & dining"));

  expect(result.error).toBe("Delete its 7 sub-categories first.");
  expect((await listCategories(db)).some((category) => category.name === "Food & dining")).toBe(true);
});

test("each category says how many payments use it", async () => {
  const db = await newDatabase();
  const delivery = await idOf(db, "Food delivery", "Food & dining");
  for (const name of ["Swiggy order", "Zomato order"]) {
    await db.runAsync(
      "INSERT INTO payments (type, name, amount_minor, currency, payment_date, category_id) VALUES ('expense', ?, 24950, 'INR', '2026-11-27', ?)",
      [name, delivery]
    );
  }

  const found = (await listCategories(db)).find((category) => category.id === delivery);
  expect(found.payment_count).toBe(2);
});

// --- Showing categories ---

test("labels show the main category before a sub-category", () => {
  expect(categoryLabel({ name: "Food delivery", parent_name: "Food & dining" })).toBe("Food & dining › Food delivery");
  expect(categoryLabel({ name: "Shopping", parent_name: null })).toBe("Shopping");
  expect(categoryLabel(null)).toBe("Uncategorised");
});

test("categories are grouped under their main category, one type at a time", async () => {
  const db = await newDatabase();
  const all = await listCategories(db);

  const spending = groupCategories(all, "expense");
  const income = groupCategories(all, "income");

  expect(spending).toHaveLength(16);
  expect(spending[0].name).toBe("Food & dining");
  expect(spending[0].subs.map((sub) => sub.name)).toEqual([
    "Groceries", "Restaurants", "Street food", "Food delivery", "Cafes & coffee", "Snacks & sweets", "Drinks & bars",
  ]);
  expect(income.map((main) => main.name)).toEqual(["Income"]);
  expect(income[0].subs).toHaveLength(9);
});

test("searching categories finds main and sub-categories, ignoring capital letters", async () => {
  const db = await newDatabase();
  const all = await listCategories(db);

  const names = searchCategories(all, "FLIGHT").map(categoryLabel);

  expect(names).toEqual(["Transport › Flights", "Moving to Germany › Flights"]);
  expect(searchCategories(all, "  ")).toEqual([]);
});

test("most-used categories come first, counting their sub-categories; unused ones keep their order", async () => {
  const db = await newDatabase();
  const delivery = await idOf(db, "Food delivery", "Food & dining");
  const metro = await idOf(db, "Metro & bus", "Transport");
  const shopping = await idOf(db, "Shopping");
  const add = (categoryId) =>
    db.runAsync(
      "INSERT INTO payments (type, name, amount_minor, currency, payment_date, category_id) VALUES ('expense', 'x', 100, 'INR', '2026-11-27', ?)",
      [categoryId]
    );
  await add(shopping);
  await add(shopping);
  await add(shopping);
  await add(metro);
  await add(metro);
  await add(delivery);

  const names = sortByUse(groupCategories(await listCategories(db), "expense")).map((main) => main.name);

  expect(names.slice(0, 5)).toEqual(["Shopping", "Transport", "Food & dining", "Housing", "Bills & utilities"]);
  expect(names).toHaveLength(16);
});