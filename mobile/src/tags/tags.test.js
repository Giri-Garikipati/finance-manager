/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { cleanTagName, cleanTagNames, TAG_NAME_MAX } from "./tagRules";
import { deleteTag, listTags, renameTag, setPaymentTags } from "./tagsDb";

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db);
  return db;
}

async function addPaymentRow(db, name = "Swiggy order") {
  const result = await db.runAsync(
    "INSERT INTO payments (type, name, amount_minor, currency, payment_date) VALUES ('expense', ?, 24950, 'INR', '2026-11-27')",
    [name]
  );
  return result.lastInsertRowId;
}

async function tagsOf(db, paymentId) {
  const rows = await db.getAllAsync(
    "SELECT t.name FROM payment_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.payment_id = ? ORDER BY t.name",
    [paymentId]
  );
  return rows.map((row) => row.name);
}

// --- Rules ---

test("a typed tag is trimmed and made lowercase", () => {
  expect(cleanTagName("  Goa Trip ")).toEqual({ name: "goa trip" });
});

test.each([["", "empty"], ["   ", "only spaces"], ["a".repeat(TAG_NAME_MAX + 1), "too long"]])(
  "%j is refused as a tag: %s",
  (text) => {
    expect(cleanTagName(text).error).toEqual(expect.any(String));
  }
);

test("a payment's tags are cleaned: lowercase, no empty ones, no repeats, order kept", () => {
  expect(cleanTagNames(["Friends", " friends ", "", "Goa", "FRIENDS"])).toEqual(["friends", "goa"]);
});

// --- Linking tags to payments ---

test("tags are created when first used, and shared by later payments", async () => {
  const db = await newDatabase();
  const first = await addPaymentRow(db);
  const second = await addPaymentRow(db, "Movie tickets");

  await setPaymentTags(db, first, ["friends", "goa"]);
  await setPaymentTags(db, second, ["friends"]);

  expect(await tagsOf(db, first)).toEqual(["friends", "goa"]);
  expect(await tagsOf(db, second)).toEqual(["friends"]);
  expect(await listTags(db)).toEqual([
    { id: expect.any(Number), name: "friends", payment_count: 2 },
    { id: expect.any(Number), name: "goa", payment_count: 1 },
  ]);
});

test("setting tags again replaces them; removed tags stay for other payments", async () => {
  const db = await newDatabase();
  const id = await addPaymentRow(db);
  await setPaymentTags(db, id, ["friends", "goa"]);

  await setPaymentTags(db, id, ["exam-week"]);

  expect(await tagsOf(db, id)).toEqual(["exam-week"]);
  expect((await listTags(db)).map((tag) => tag.name)).toEqual(["exam-week", "friends", "goa"]);
});

// --- Renaming and deleting ---

test("renaming a tag saves it in lowercase, and its payments show the new name", async () => {
  const db = await newDatabase();
  const id = await addPaymentRow(db);
  await setPaymentTags(db, id, ["goa-trip"]);
  const [tag] = await listTags(db);

  expect(await renameTag(db, tag.id, " Goa 2027 ")).toEqual({});

  expect(await tagsOf(db, id)).toEqual(["goa 2027"]);
});

test("renaming a tag to another tag's name is refused", async () => {
  const db = await newDatabase();
  const id = await addPaymentRow(db);
  await setPaymentTags(db, id, ["friends", "goa"]);
  const goa = (await listTags(db)).find((tag) => tag.name === "goa");

  expect((await renameTag(db, goa.id, "FRIENDS")).error).toEqual(expect.any(String));
});

test("deleting a tag removes it from payments and keeps the payments", async () => {
  const db = await newDatabase();
  const id = await addPaymentRow(db);
  await setPaymentTags(db, id, ["friends", "goa"]);
  const goa = (await listTags(db)).find((tag) => tag.name === "goa");

  await deleteTag(db, goa.id);

  expect(await tagsOf(db, id)).toEqual(["friends"]);
  expect((await db.getFirstAsync("SELECT COUNT(*) AS n FROM payments")).n).toBe(1);
});

test("the same tag in different capitals on two payments is one tag, not two", async () => {
  const db = await newDatabase();

  await setPaymentTags(db, await addPaymentRow(db), cleanTagNames(["Friends"]));
  await setPaymentTags(db, await addPaymentRow(db, "Movie tickets"), cleanTagNames(["FRIENDS"]));

  expect(await listTags(db)).toEqual([{ id: expect.any(Number), name: "friends", payment_count: 2 }]);
});