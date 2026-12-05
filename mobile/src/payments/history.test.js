import { groupByDay, totals } from "./history";

// A fake payment; pass fields to change for one test.
function payment(changes) {
  return { type: "expense", name: "Swiggy order", amount_minor: 24950, currency: "INR", payment_date: "2026-11-27", ...changes };
}

test("payments are grouped by day, keeping their order", () => {
  const list = [
    payment({ id: 3, payment_date: "2026-11-29" }),
    payment({ id: 2, payment_date: "2026-11-29" }),
    payment({ id: 1, payment_date: "2026-11-27" }),
  ];

  const days = groupByDay(list);

  expect(days.map((day) => day.date)).toEqual(["2026-11-29", "2026-11-27"]);
  expect(days[0].payments.map((p) => p.id)).toEqual([3, 2]);
  expect(days[1].payments.map((p) => p.id)).toEqual([1]);
});

test("no payments means no days", () => {
  expect(groupByDay([])).toEqual([]);
});

test("spent and received are added up separately", () => {
  const list = [
    payment({ amount_minor: 24950 }),
    payment({ amount_minor: 6000 }),
    payment({ type: "income", amount_minor: 1500000 }),
  ];

  expect(totals(list)).toEqual([{ currency: "INR", spent: 30950, received: 1500000 }]);
});

test("rupees and euros are never added together", () => {
  const list = [payment({ amount_minor: 24950 }), payment({ amount_minor: 350, currency: "EUR" })];

  expect(totals(list)).toEqual([
    { currency: "EUR", spent: 350, received: 0 },
    { currency: "INR", spent: 24950, received: 0 },
  ]);
});

test("no payments means no totals", () => {
  expect(totals([])).toEqual([]);
});

test("payments for someone else and their paybacks are shown but not counted", () => {
  const list = [
    { type: "expense", amount_minor: 24950, currency: "INR" },
    { type: "expense", amount_minor: 84000, currency: "INR", person_id: 1 }, // medicines for Mom
    { type: "income", amount_minor: 84000, currency: "INR", person_id: 1 }, // Mom paid back
  ];
  expect(totals(list)).toEqual([{ currency: "INR", spent: 24950, received: 0 }]);
});
