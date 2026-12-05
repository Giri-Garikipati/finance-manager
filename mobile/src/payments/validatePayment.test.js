import { TAG_NAME_MAX, TAGS_PER_PAYMENT_MAX } from "../tags/tagRules";
import { NAME_MAX, NOTE_MAX, validatePayment } from "./validatePayment";

// The form as someone might fill it in; pass fields to change for one test.
function form(changes = {}) {
  return {
    type: "expense",
    amount: "249.50",
    name: "Swiggy order",
    date: "2026-11-27",
    note: "",
    currency: "INR",
    category: null,
    ...changes,
  };
}

const foodDelivery = { id: 5, name: "Food delivery", type: "expense", parent_name: "Food & dining" };
const moneyFromHome = { id: 108, name: "Money from home", type: "income", parent_name: "Income" };

test("a filled-in form becomes a payment ready to save", () => {
  expect(validatePayment(form())).toEqual({
    payment: {
      type: "expense",
      name: "Swiggy order",
      amount_minor: 24950,
      currency: "INR",
      payment_date: "2026-11-27",
      payment_time: null, // no time given
      note: null,
      category_id: null, // Uncategorised
      payment_method_id: null, // no method picked
      tags: [],
      person: null, // your own payment
      remind_on: null,
    },
  });
});

test("the picked payment method is saved by its id", () => {
  expect(validatePayment(form({ methodId: 2 })).payment.payment_method_id).toBe(2);
});

test("the picked category is saved by its id", () => {
  expect(validatePayment(form({ category: foodDelivery })).payment.category_id).toBe(5);
  expect(validatePayment(form({ type: "income", category: moneyFromHome })).payment.category_id).toBe(108);
});

test("an expense can't be in an income category, or the other way round", () => {
  expect(Object.keys(validatePayment(form({ category: moneyFromHome })).errors)).toEqual(["category"]);
  expect(Object.keys(validatePayment(form({ type: "income", category: foodDelivery })).errors)).toEqual(["category"]);
});

test("spaces around the name and note are removed", () => {
  const { payment } = validatePayment(form({ name: "  Metro card  ", note: " top-up " }));
  expect(payment.name).toBe("Metro card");
  expect(payment.note).toBe("top-up");
});

test("income is allowed too", () => {
  expect(validatePayment(form({ type: "income" })).payment.type).toBe("income");
});

test("the longest allowed name and note are accepted", () => {
  const result = validatePayment(form({ name: "a".repeat(NAME_MAX), note: "b".repeat(NOTE_MAX) }));
  expect(result.errors).toBeUndefined();
});

test.each([
  ["amount", { amount: "" }],
  ["amount", { amount: "0" }],
  ["amount", { amount: "12.345" }],
  ["amount", { amount: "abc" }],
  ["amount", { amount: "-5" }],
  ["name", { name: "" }],
  ["name", { name: "    " }],
  ["name", { name: "a".repeat(NAME_MAX + 1) }],
  ["date", { date: "2026-02-30" }],
  ["date", { date: "" }],
  ["note", { note: "b".repeat(NOTE_MAX + 1) }],
  ["type", { type: "transfer" }],
  ["currency", { currency: "" }],
  ["currency", { currency: "inr" }],
])("a wrong %s is explained: %j", (field, changes) => {
  const result = validatePayment(form(changes));
  expect(result.payment).toBeUndefined();
  expect(Object.keys(result.errors)).toEqual([field]);
  expect(result.errors[field]).toEqual(expect.any(String));
});

test("every mistake is reported at once, not one at a time", () => {
  const result = validatePayment(form({ amount: "", name: "" }));
  expect(Object.keys(result.errors).sort()).toEqual(["amount", "name"]);
});

test("tags are cleaned: lowercase, no repeats, no empty ones", () => {
  expect(validatePayment(form({ tags: ["Friends", " friends", "", "Goa"] })).payment.tags).toEqual(["friends", "goa"]);
});

test("at most 10 tags, each at most 30 characters", () => {
  const eleven = Array.from({ length: TAGS_PER_PAYMENT_MAX + 1 }, (_, i) => `tag${i}`);
  expect(Object.keys(validatePayment(form({ tags: eleven })).errors)).toEqual(["tags"]);
  expect(Object.keys(validatePayment(form({ tags: ["a".repeat(TAG_NAME_MAX + 1)] })).errors)).toEqual(["tags"]);
  expect(validatePayment(form({ tags: eleven.slice(0, TAGS_PER_PAYMENT_MAX) })).errors).toBeUndefined();
});
// --- The time ---

test("a time like 14:05 is saved as it is; no time is saved as none", () => {
  expect(validatePayment(form({ time: "14:05" })).payment.payment_time).toBe("14:05");
  expect(validatePayment(form({ time: null })).payment.payment_time).toBeNull();
});

test.each(["25:00", "9:5", "noon"])("the time %j is refused", (time) => {
  expect(validatePayment(form({ time })).errors.time).toBe("Pick a real time.");
});

// --- Paid for someone else ---

test("a payment for someone else keeps their name and the reminder date", () => {
  const result = validatePayment(form({ forSomeone: true, person: "  Mom ", remindOn: "2026-11-30" }));
  expect(result.payment.person).toBe("Mom");
  expect(result.payment.remind_on).toBe("2026-11-30");
});

test("two spaces typed by mistake inside a name become one, so it's the same person", () => {
  const result = validatePayment(form({ forSomeone: true, person: "Ravi   Kumar" }));
  expect(result.payment.person).toBe("Ravi Kumar");
});

test("someone paying you back has no reminder", () => {
  const result = validatePayment(form({ type: "income", forSomeone: true, person: "Mom", remindOn: "2026-11-30" }));
  expect(result.payment).toMatchObject({ type: "income", person: "Mom", remind_on: null });
});

test("with the switch off, the person and reminder are left out", () => {
  const result = validatePayment(form({ forSomeone: false, person: "Mom", remindOn: "2026-11-30" }));
  expect(result.payment).toMatchObject({ person: null, remind_on: null });
});

test("with the switch on, someone must be picked", () => {
  expect(validatePayment(form({ forSomeone: true, person: " " })).errors.person).toMatch(/who it was for/);
  expect(validatePayment(form({ type: "income", forSomeone: true, person: null })).errors.person).toMatch(/who paid you back/);
  expect(validatePayment(form({ forSomeone: true, person: "x".repeat(31) })).errors.person).toMatch(/at most 30/);
});

test("\"Don't remind me\" or a broken date means no reminder", () => {
  expect(validatePayment(form({ forSomeone: true, person: "Mom", remindOn: null })).payment.remind_on).toBeNull();
  expect(validatePayment(form({ forSomeone: true, person: "Mom", remindOn: "2026-02-30" })).payment.remind_on).toBeNull();
});
