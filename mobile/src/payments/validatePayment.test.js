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
    ...changes,
  };
}

test("a filled-in form becomes a payment ready to save", () => {
  expect(validatePayment(form())).toEqual({
    payment: {
      type: "expense",
      name: "Swiggy order",
      amount_minor: 24950,
      currency: "INR",
      payment_date: "2026-11-27",
      note: null,
    },
  });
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
