/** @jest-environment node */
import { allowanceInputs } from "../allowance/allowanceDb";
import { monthSummary } from "../dashboard/dashboardDb";
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { setNotifySettings } from "../notifications/notifyDb";
import { rebookNotifications } from "../notifications/rebook";
import { addPayment, getPayment, updatePayment } from "../payments/paymentsDb";
import { deletePerson, listPeople, personIdFor, renamePerson } from "../people/peopleDb";
import { sortForReview } from "../statements/importDb";
import { checkPayback, paybackNote, paybackPayment, paybackReminders, reminderWording, whoOwesWhat } from "./owed";
import { listOwed, owedPaymentIds, recordPayback } from "./owedDb";

// The phone part of notifications is replaced by pretend functions.
jest.mock("../notifications/scheduler", () => ({
  hasPermission: jest.fn(async () => true),
  askPermission: jest.fn(async () => true),
  bookNotifications: jest.fn(async () => {}),
  cancelNotifications: jest.fn(async () => {}),
}));

const TODAY = "2026-12-06";

// A payment with a person, as the database returns it; pass fields to change.
let nextId = 1;
function row(changes) {
  return {
    id: nextId++, type: "expense", name: "Medicines", amount_minor: 84000, currency: "INR",
    payment_date: "2026-12-02", payment_time: "18:10", person_id: 1, person_name: "Mom", remind_on: null,
    ...changes,
  };
}

// --- Who owes what ---

test("what someone owes is what you paid for them minus what they paid back", () => {
  const groups = whoOwesWhat([
    row({ name: "Medicines", amount_minor: 84000 }),
    row({ name: "Groceries", amount_minor: 45000, payment_date: "2026-12-04" }),
  ]);
  expect(groups).toHaveLength(1);
  expect(groups[0]).toMatchObject({ personId: 1, personName: "Mom", currency: "INR", owed: 129000 });
  expect(groups[0].payments.map((p) => [p.name, p.left])).toEqual([["Medicines", 84000], ["Groceries", 45000]]);
});

test("a payback pays off the oldest payments first, and can cover part of one", () => {
  const [mom] = whoOwesWhat([
    row({ name: "Groceries", amount_minor: 45000, payment_date: "2026-12-04" }),
    row({ name: "Medicines", amount_minor: 84000, payment_date: "2026-12-02" }),
    row({ type: "income", name: "Mom paid back", amount_minor: 100000, payment_date: "2026-12-05" }),
  ]);
  expect(mom.owed).toBe(29000);
  expect(mom.payments.map((p) => [p.name, p.amount, p.left])).toEqual([["Groceries", 45000, 29000]]);
});

test("someone who paid everything back owes nothing and isn't listed", () => {
  expect(
    whoOwesWhat([row({ amount_minor: 84000 }), row({ type: "income", name: "Mom paid back", amount_minor: 84000 })])
  ).toEqual([]);
});

test("each person and each currency is kept apart, A to Z", () => {
  const groups = whoOwesWhat([
    row({ person_id: 2, person_name: "Ravi", amount_minor: 30000 }),
    row({ amount_minor: 84000 }),
    row({ amount_minor: 2000, currency: "EUR" }),
  ]);
  expect(groups.map((g) => [g.personName, g.currency, g.owed])).toEqual([
    ["Mom", "EUR", 2000],
    ["Mom", "INR", 84000],
    ["Ravi", "INR", 30000],
  ]);
});

// --- Paying back ---

const owing = () =>
  whoOwesWhat([
    row({ name: "Medicines", amount_minor: 84000, payment_date: "2026-12-02" }),
    row({ name: "Groceries", amount_minor: 45000, payment_date: "2026-12-04" }),
  ])[0];

test("the payback says what it was for", () => {
  expect(paybackNote(owing(), 129000, TODAY)).toBe("For Medicines (2 Dec) and Groceries (4 Dec)");
  expect(paybackNote(owing(), 100000, TODAY)).toBe("For Medicines (2 Dec) and part of Groceries (4 Dec)");
  expect(paybackNote(owing(), 50000, TODAY)).toBe("For part of Medicines (2 Dec)");
});

test("a long list ends with how many more", () => {
  const many = whoOwesWhat(
    [1, 2, 3, 4, 5].map((day) => row({ name: `Item ${day}`, amount_minor: 1000, payment_date: `2026-12-0${day}` }))
  )[0];
  expect(paybackNote(many, 5000, TODAY)).toBe("For Item 1 (1 Dec), Item 2 (2 Dec), Item 3 (3 Dec) and 2 more");
});

test("a payback is saved as an income with the person, dated now", () => {
  expect(paybackPayment(owing(), 84000, { today: TODAY, time: "19:45" })).toEqual({
    type: "income",
    name: "Mom paid back",
    amount_minor: 84000,
    currency: "INR",
    payment_date: TODAY,
    payment_time: "19:45",
    note: "For Medicines (2 Dec)",
    category_id: null,
    payment_method_id: null,
    tags: [],
    person: "Mom",
    remind_on: null,
  });
});

test("the amount paid back must be above 0 and no more than they owe", () => {
  expect(checkPayback("840", owing())).toEqual({ amount: 84000 });
  expect(checkPayback("1,290", owing())).toEqual({ amount: 129000 });
  expect(checkPayback("0", owing()).error).toMatch(/above 0/);
  expect(checkPayback("abc", owing()).error).toMatch(/above 0/);
  expect(checkPayback("1300", owing()).error).toBe(
    "That’s more than Mom owes you (₹1,290.00). Add anything extra as income."
  );
});

// --- Reminders ---

const remind = (groups, options = {}) =>
  paybackReminders(groups, { today: TODAY, nowTime: "08:00", time: "09:00", windowDays: 10, ...options });

test("reminders start on the chosen day and come every 3 days", () => {
  const groups = whoOwesWhat([row({ remind_on: "2026-12-07" })]);
  const planned = remind(groups);
  expect(planned.map((n) => n.date)).toEqual(["2026-12-07", "2026-12-10", "2026-12-13", "2026-12-16"]);
  expect(planned[0]).toMatchObject({
    id: "payback-1-INR-2026-12-07",
    time: "09:00",
    title: "Mom owes you ₹840.00",
    kind: "payback",
    data: { kind: "payback", personId: 1, currency: "INR", amount: 84000 },
  });
});

test("booking again later keeps the same 3-day rhythm, and skips today once its time has passed", () => {
  const groups = whoOwesWhat([row({ remind_on: "2026-12-01" })]); // 1, 4, 7, 10...
  expect(remind(groups).map((n) => n.date).slice(0, 2)).toEqual(["2026-12-07", "2026-12-10"]);
  const fromThe4th = { today: "2026-12-04", windowDays: 6 };
  expect(remind(groups, { ...fromThe4th, nowTime: "08:59" }).map((n) => n.date)).toEqual(["2026-12-04", "2026-12-07", "2026-12-10"]);
  expect(remind(groups, { ...fromThe4th, nowTime: "09:00" }).map((n) => n.date)).toEqual(["2026-12-07", "2026-12-10"]);
});

test("one reminder per person covers all they owe, from their earliest reminder date", () => {
  const groups = whoOwesWhat([
    row({ name: "Medicines", remind_on: "2026-12-09" }),
    row({ name: "Groceries", amount_minor: 45000, payment_date: "2026-12-04", remind_on: "2026-12-07" }),
  ]);
  const planned = remind(groups, { windowDays: 3 });
  expect(planned.map((n) => n.date)).toEqual(["2026-12-07"]);
  expect(planned[0].title).toBe("Mom owes you ₹1,290.00");
  expect(planned[0].body).toBe("For Medicines (2 Dec) and Groceries (4 Dec). Tap “Received the money” once they’ve paid you back.");
});

test("no reminders once paid back, or when you chose “Don't”", () => {
  const paid = whoOwesWhat([row({ remind_on: "2026-12-07" }), row({ type: "income", amount_minor: 84000 })]);
  expect(remind(paid)).toEqual([]);
  expect(remind(whoOwesWhat([row({ remind_on: null })]))).toEqual([]);
});

test("with amounts hidden, the reminder has no amount", () => {
  const wording = reminderWording(owing(), true, TODAY);
  expect(wording.title).toBe("Mom owes you money");
  expect(`${wording.title}${wording.body}`).not.toMatch(/₹/);
});

// --- In the database ---

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db);
  return db;
}

function payment(changes = {}) {
  return {
    type: "expense", name: "Medicines", amount_minor: 84000, currency: "INR",
    payment_date: "2026-12-02", payment_time: "18:10", note: null, category_id: null, payment_method_id: null,
    tags: [], person: "Mom", remind_on: "2026-12-07",
    ...changes,
  };
}

test("saving a payment for a new person adds them; capital letters don't make a second one", async () => {
  const db = await newDatabase();
  const id = await addPayment(db, payment({ person: "Mom" }));
  await addPayment(db, payment({ person: "mom", name: "Groceries" }));

  expect((await listPeople(db)).map((p) => [p.name, p.payment_count])).toEqual([["Mom", 2]]);
  expect(await getPayment(db, id)).toMatchObject({ person_name: "Mom", remind_on: "2026-12-07" });
});

test("a payment can be changed to be for someone, and back to your own", async () => {
  const db = await newDatabase();
  const id = await addPayment(db, payment({ person: null, remind_on: null }));
  expect(await getPayment(db, id)).toMatchObject({ person_id: null, remind_on: null });

  await updatePayment(db, id, payment({ person: "Mom" }));
  expect(await getPayment(db, id)).toMatchObject({ person_name: "Mom", remind_on: "2026-12-07" });

  await updatePayment(db, id, payment({ person: null }));
  expect(await getPayment(db, id)).toMatchObject({ person_id: null, remind_on: null }); // no reminder without a person
});

test("only an expense for someone keeps a reminder date", async () => {
  const db = await newDatabase();
  const id = await addPayment(db, payment({ type: "income", name: "Mom paid back" }));
  expect((await getPayment(db, id)).remind_on).toBeNull();
});

test("“Received the money” adds the payback and clears what was owed", async () => {
  const db = await newDatabase();
  await addPayment(db, payment());
  const [mom] = await listOwed(db);

  const saved = await recordPayback(db, { personId: mom.personId, currency: "INR", amount: 84000 }, new Date(2026, 11, 6, 19, 45));

  expect(saved).toMatchObject({ name: "Mom paid back", amount_minor: 84000, payment_date: TODAY, payment_time: "19:45" });
  expect(await getPayment(db, saved.id)).toMatchObject({
    type: "income",
    person_name: "Mom",
    note: "For Medicines (2 Dec)",
  });
  expect(await listOwed(db)).toEqual([]);
  expect(await owedPaymentIds(db)).toEqual(new Set());
});

test("a part payback leaves the rest owed, and never more than is owed is recorded", async () => {
  const db = await newDatabase();
  const medicines = await addPayment(db, payment());
  const groceries = await addPayment(db, payment({ name: "Groceries", amount_minor: 45000, payment_date: "2026-12-04" }));
  const [mom] = await listOwed(db);

  await recordPayback(db, { personId: mom.personId, currency: "INR", amount: 100000 });
  expect((await listOwed(db))[0].owed).toBe(29000);
  expect(await owedPaymentIds(db)).toEqual(new Set([groceries]));
  expect(medicines).toBeDefined();

  // An old notification still says ₹1,290: only the ₹290 still owed is recorded.
  const rest = await recordPayback(db, { personId: mom.personId, currency: "INR", amount: 129000 });
  expect(rest.amount_minor).toBe(29000);
  expect(await recordPayback(db, { personId: mom.personId, currency: "INR", amount: 129000 })).toBeNull();
});

test("money for someone else doesn't change Safe to spend or the month's spending", async () => {
  const db = await newDatabase();
  await addPayment(db, payment({ person: null, name: "Pocket money", type: "income", amount_minor: 1500000, payment_date: "2026-12-01", remind_on: null }));
  await addPayment(db, payment({ person: null, name: "Chai", amount_minor: 6000, payment_date: TODAY, remind_on: null }));
  const before = await allowanceInputs(db, TODAY, "INR");
  const summaryBefore = await monthSummary(db, "2026-12", "INR");

  await addPayment(db, payment({ payment_date: TODAY })); // medicines for Mom, today
  const [mom] = await listOwed(db);
  await recordPayback(db, { personId: mom.personId, currency: "INR", amount: 84000 }, new Date(2026, 11, 6, 20, 0));

  expect(await allowanceInputs(db, TODAY, "INR")).toEqual(before);
  expect(await monthSummary(db, "2026-12", "INR")).toEqual(summaryBefore);
  expect(summaryBefore).toMatchObject({ spent: 6000, received: 1500000 });
});

test("the bank's row for Mom's payback is flagged as maybe already added, so it isn't counted twice", async () => {
  const db = await newDatabase();
  await addPayment(db, payment());
  const [mom] = await listOwed(db);
  await recordPayback(db, { personId: mom.personId, currency: "INR", amount: 84000 }, new Date(2026, 11, 6, 20, 0));

  const statement = [{ line: 2, date: "2026-12-05", time: null, type: "income", amount: 84000, description: "UPI-MOM", key: "k1" }];
  const sorted = await sortForReview(db, statement, "INR");

  expect(sorted.fresh).toEqual([]);
  expect(sorted.maybe[0].match).toEqual({ name: "Mom paid back", date: TODAY });
});

test("people can be renamed, and only deleted when no payments are linked", async () => {
  const db = await newDatabase();
  await addPayment(db, payment());
  const mom = await personIdFor(db, "Mom");
  const ravi = await personIdFor(db, "Ravi");

  expect(await renamePerson(db, mom, "Amma")).toEqual({});
  expect((await renamePerson(db, ravi, "amma")).error).toMatch(/already in this list/);
  expect((await deletePerson(db, mom)).error).toMatch(/Payments are linked/);
  expect(await deletePerson(db, ravi)).toEqual({});
  expect((await listPeople(db)).map((p) => p.name)).toEqual(["Amma"]);
});

test("payback reminders are booked along with repeating payments, and stop once paid back", async () => {
  const db = await newDatabase();
  await setNotifySettings(db, { on: true });
  await addPayment(db, payment({ remind_on: "2026-12-07" }));
  const now = new Date(2026, 11, 6, 12, 0);

  const booked = await rebookNotifications(db, now);
  expect(booked[0]).toMatchObject({ date: "2026-12-07", title: "Mom owes you ₹840.00" });
  expect(booked.every((n) => n.kind === "payback")).toBe(true);

  const [mom] = await listOwed(db);
  await recordPayback(db, { personId: mom.personId, currency: "INR", amount: 84000 }, now);
  expect(await rebookNotifications(db, now)).toEqual([]);
});
