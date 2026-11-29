/** @jest-environment node */
import { checkName } from "../checkName";
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { addMethod, deleteMethod, listMethods, METHOD_NAME_MAX, renameMethod } from "./methodsDb";

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db); // includes the starter methods
  return db;
}

async function names(db) {
  return (await listMethods(db)).map((method) => method.name);
}

async function idOf(db, name) {
  return (await listMethods(db)).find((method) => method.name === name).id;
}

// --- The shared name check ---

test.each([
  ["", "Give it a name."],
  ["   ", "Give it a name."],
  ["abcdef", "Use at most 5 characters."],
  [" CASH ", "“CASH” is already in this list."],
])("checkName refuses %j: %s", (name, error) => {
  expect(checkName(name, [{ id: 1, name: "Cash" }], { max: 5 })).toEqual({ error });
});

// --- Adding, renaming and deleting methods ---

test("a new method is cleaned up and added at the end", async () => {
  const db = await newDatabase();

  const { id } = await addMethod(db, "  HDFC credit card ");

  const all = await listMethods(db);
  expect(all[all.length - 1]).toEqual({ id, name: "HDFC credit card", payment_count: 0 });
});

test.each([
  ["upi", "already used (capital letters don't count)"],
  ["", "empty"],
  ["a".repeat(METHOD_NAME_MAX + 1), "too long"],
])("adding %j is refused: %s", async (name) => {
  const db = await newDatabase();

  expect((await addMethod(db, name)).error).toEqual(expect.any(String));
  expect(await names(db)).toHaveLength(8);
});

test("renaming a method changes it everywhere; another method's name is refused", async () => {
  const db = await newDatabase();
  const upi = await idOf(db, "UPI");

  expect(await renameMethod(db, upi, "UPI (GPay)")).toEqual({});
  expect(await names(db)).toContain("UPI (GPay)");
  expect((await renameMethod(db, upi, "cash")).error).toEqual(expect.any(String));
  expect(await renameMethod(db, upi, "upi (gpay)")).toEqual({}); // its own name in new capitals is fine
});

test("deleting a method keeps its payments, with no method", async () => {
  const db = await newDatabase();
  const upi = await idOf(db, "UPI");
  await db.runAsync(
    "INSERT INTO payments (type, name, amount_minor, currency, payment_date, payment_method_id) VALUES ('expense', 'Swiggy order', 24950, 'INR', '2026-11-27', ?)",
    [upi]
  );
  expect((await listMethods(db)).find((method) => method.id === upi).payment_count).toBe(1);

  await deleteMethod(db, upi);

  expect(await names(db)).not.toContain("UPI");
  expect(await db.getFirstAsync("SELECT name, payment_method_id FROM payments")).toEqual({
    name: "Swiggy order",
    payment_method_id: null,
  });
});
