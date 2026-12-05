// Realistic fake payments for trying the app in the preview: about three months of a
// student's spending in India. Never real data. Only the preview shows the button that
// loads them (see the Settings screen).
import { listCategories } from "../categories/categoriesDb";
import { addDays } from "../dates";
import { listMethods } from "../methods/methodsDb";
import { addRecurring, cancelRecurring, pauseRecurring } from "../recurring/recurringDb";
import { addCheck } from "../yourMoney/yourMoneyDb";
import { addPayment } from "./paymentsDb";

// [days ago, type, name, amount in paise, note, tags]. 24950 paise = Rs 249.50.
const SAMPLES = [
  [0, "expense", "Chai and samosa", 6000, null],
  [0, "expense", "Swiggy order", 34800, "Biryani with roommates", ["friends"]],
  [1, "expense", "Metro card recharge", 50000, null],
  [3, "expense", "Blinkit groceries", 61240, null],
  [4, "expense", "Uber to college", 18600, "Missed the bus", ["college"]],
  [6, "expense", "Zomato order", 27350, null],
  [8, "expense", "Movie tickets", 52000, "Two tickets", ["friends", "weekend"]],
  [9, "expense", "Photocopies and print-outs", 8500, "DBMS notes", ["college", "exam-week"]],
  [11, "expense", "Rapido ride", 9400, null],
  [12, "income", "Tutoring payment", 200000, "Maths, class 10"],
  [13, "expense", "Swiggy order", 21900, null],
  [16, "expense", "Amazon - phone case", 39900, null],
  [18, "expense", "Chai and samosa", 4500, null],
  [21, "expense", "Zomato order", 31500, null],
  [23, "expense", "Blinkit groceries", 48720, null],
  [27, "expense", "Uber to college", 21300, null],
  [29, "expense", "Haircut", 25000, null],
  [31, "expense", "Metro card recharge", 50000, null],
  [33, "expense", "Swiggy order", 28600, null],
  [36, "expense", "Books - DBMS textbook", 64500, "Second-hand", ["college"]],
  [38, "expense", "Chai and samosa", 5500, null],
  [40, "income", "Freelance website project", 600000, "Portfolio site for a local bakery", ["portfolio"]],
  [41, "expense", "Blinkit groceries", 55380, null],
  [43, "expense", "Zomato order", 24900, null],
  [46, "expense", "Rapido ride", 11200, null],
  [48, "expense", "Swiggy order", 36200, "Exam week", ["exam-week"]],
  [52, "expense", "Electricity bill share", 42000, null],
  [57, "expense", "Uber to college", 19800, null],
  [60, "expense", "Chai and samosa", 6000, null],
  [61, "expense", "Metro card recharge", 50000, null],
  [64, "expense", "Zomato order", 26700, null],
  [67, "expense", "Blinkit groceries", 52810, null],
  [69, "expense", "Movie tickets", 26000, null, ["weekend"]],
  [72, "income", "Tutoring payment", 200000, "Maths, class 10"],
  [73, "expense", "Swiggy order", 19900, null],
  [77, "expense", "Amazon - earphones", 129900, null],
  [79, "expense", "Rapido ride", 8700, null],
  [82, "expense", "Chai and samosa", 5000, null],
  [84, "expense", "Zomato order", 33400, null],
  [87, "expense", "Uber to college", 20500, null],
];

// Which starter category each sample goes in: [main category, sub-category or null].
// "Photocopies and print-outs" is left out on purpose, to show an Uncategorised payment.
const SAMPLE_CATEGORIES = {
  "Chai and samosa": ["Food & dining", "Street food"],
  "Swiggy order": ["Food & dining", "Food delivery"],
  "Zomato order": ["Food & dining", "Food delivery"],
  "Blinkit groceries": ["Food & dining", "Groceries"],
  "Hostel mess fee": ["Food & dining", null], // a main category on its own
  "Metro card recharge": ["Transport", "Metro & bus"],
  "Uber to college": ["Transport", "Auto & cab"],
  "Rapido ride": ["Transport", "Auto & cab"],
  "Mobile recharge": ["Bills & utilities", "Mobile recharge"],
  "Electricity bill share": ["Bills & utilities", "Electricity"],
  "Spotify": ["Subscriptions", "Music streaming"],
  "Netflix": ["Subscriptions", "Video streaming"],
  "Amazon - phone case": ["Shopping", "Electronics"],
  "Amazon - earphones": ["Shopping", "Electronics"],
  "Movie tickets": ["Entertainment", "Movies"],
  "Gym membership": ["Health", "Gym & fitness"],
  "Books - DBMS textbook": ["Education", "Books"],
  "Haircut": ["Personal care", "Salon & haircut"],
  "Pocket money from home": ["Income", "Money from home"],
  "Tutoring payment": ["Income", "Part-time job"],
  "Freelance website project": ["Income", "Freelance"],
  "Google One storage": ["Subscriptions", "Cloud storage"],
  "Amazon Prime": ["Subscriptions", "Video streaming"],
  "Duolingo Super": ["Subscriptions", "Learning apps"],
  "Disney+ Hotstar": ["Subscriptions", "Video streaming"],
  "Medicines": ["Health", "Medicines"],
  "Groceries for home": ["Food & dining", "Groceries"],
  "Vegetables": ["Food & dining", "Groceries"],
  "Movie ticket for Ravi": ["Entertainment", "Movies"],
};

// How each sample was paid. "Photocopies and print-outs" has none, to show a payment
// without a method.
const SAMPLE_METHODS = {
  "Chai and samosa": "Cash",
  "Swiggy order": "UPI",
  "Zomato order": "UPI",
  "Blinkit groceries": "UPI",
  "Hostel mess fee": "Bank transfer",
  "Metro card recharge": "UPI",
  "Uber to college": "UPI",
  "Rapido ride": "Cash",
  "Mobile recharge": "UPI",
  "Electricity bill share": "UPI",
  "Spotify": "Debit card",
  "Netflix": "Debit card",
  "Amazon - phone case": "Pay later",
  "Amazon - earphones": "Debit card",
  "Movie tickets": "UPI",
  "Gym membership": "UPI",
  "Books - DBMS textbook": "Cash",
  "Haircut": "Cash",
  "Pocket money from home": "Bank transfer",
  "Tutoring payment": "UPI",
  "Freelance website project": "Bank transfer",
  "Google One storage": "Debit card",
  "Amazon Prime": "Debit card",
  "Duolingo Super": "Debit card",
  "Disney+ Hotstar": "UPI",
  "Medicines": "UPI",
  "Groceries for home": "UPI",
  "Vegetables": "Cash",
  "Movie ticket for Ravi": "UPI",
};

// Paid for someone else, who pays you back later: [days ago, name, amount in paise, who,
// remind in how many days (null: don't)]. Mom has paid back the vegetables, not the rest.
const SAMPLE_FOR_OTHERS = [
  [2, "Medicines", 84000, "Mom", 1],
  [4, "Groceries for home", 45000, "Mom", 3],
  [9, "Movie ticket for Ravi", 26000, "Ravi", null],
  [18, "Vegetables", 60000, "Mom", 3],
];
const SAMPLE_PAYBACKS = [[15, "Mom paid back", 60000, "Mom", "For Vegetables"]];

// "Your money": what you had before the first sample payment (the yearly Amazon Prime, 200
// days ago), and a correction 3 days ago that was ₹150 less than the app worked out (a
// forgotten chai, say).
const SAMPLE_START = { daysAgo: 201, amount: 1200000 };
const SAMPLE_CORRECTION = { daysAgo: 3, unrecorded: -15000 };

// Payments that repeat: [name, type, amount in paise, how often, started how many days ago,
// and optionally "paused" or "cancelled" afterwards]. Loading them sets them up as recurring
// payments; the app then adds their past payments itself, the same way it does for real ones.
const SAMPLE_RECURRING = [
  ["Pocket money from home", "income", 1500000, "monthly", 91],
  ["Hostel mess fee", "expense", 450000, "monthly", 92],
  ["Netflix", "expense", 19900, "monthly", 85],
  ["Spotify", "expense", 11900, "monthly", 95],
  ["Gym membership", "expense", 120000, "monthly", 80, "paused"], // paused for exam month
  ["Mobile recharge", "expense", 29900, "monthly", 75],
  ["Google One storage", "expense", 13000, "monthly", 60],
  ["Amazon Prime", "expense", 149900, "yearly", 200],
  ["Duolingo Super", "expense", 399900, "yearly", 150], // learning German
  ["Disney+ Hotstar", "expense", 29900, "monthly", 70, "cancelled"],
];

/**
 * The sample payments, dated backwards from `today` so they always look recent.
 * Each has `categoryPath` ([main, sub]) and `methodName` instead of ids, because ids
 * differ per phone.
 */
// Times of day for the samples, taken in turn, so the preview shows payments with times.
const SAMPLE_TIMES = ["08:40", "13:15", "19:30", "10:05", "21:50", "16:20"];

export function samplePayments(today) {
  return SAMPLES.map(([daysAgo, type, name, amountMinor, note, tags = []], index) => ({
    type,
    name,
    amount_minor: amountMinor,
    currency: "INR",
    payment_date: addDays(today, -daysAgo),
    payment_time: SAMPLE_TIMES[index % SAMPLE_TIMES.length],
    note,
    tags,
    categoryPath: SAMPLE_CATEGORIES[name] ?? null,
    methodName: SAMPLE_METHODS[name] ?? null,
  }));
}

/**
 * Saves the sample payments (each with its tags in one go: addPayment uses a transaction),
 * then sets up the sample recurring payments, which add their own past payments.
 * Returns { payments, recurring }: how many payments were added in all, and how many
 * recurring payments were set up. A sample whose category or method was renamed or
 * deleted is saved without it.
 */
export async function loadSamplePayments(db, today) {
  const categoryIds = new Map();
  for (const category of await listCategories(db)) {
    categoryIds.set(`${category.parent_name ?? category.name}/${category.parent_name ? category.name : ""}`, category.id);
  }
  const methodIds = new Map((await listMethods(db)).map((method) => [method.name, method.id]));

  // The ids on this phone for a sample's category path and method name.
  function idsFor(categoryPath, methodName) {
    const categoryKey = categoryPath ? `${categoryPath[0]}/${categoryPath[1] ?? ""}` : null;
    return {
      category_id: categoryIds.get(categoryKey) ?? null,
      payment_method_id: methodIds.get(methodName) ?? null,
    };
  }

  const payments = samplePayments(today);
  for (const { categoryPath, methodName, ...payment } of payments) {
    await addPayment(db, { ...payment, ...idsFor(categoryPath, methodName) });
  }

  let added = payments.length;
  for (const [daysAgo, name, amountMinor, person, remindIn] of SAMPLE_FOR_OTHERS) {
    await addPayment(db, {
      type: "expense",
      name,
      amount_minor: amountMinor,
      currency: "INR",
      payment_date: addDays(today, -daysAgo),
      payment_time: "17:40",
      note: null,
      tags: [],
      person,
      // Reminders counted from the day it was paid, as if added then.
      remind_on: remindIn === null ? null : addDays(today, remindIn - daysAgo),
      ...idsFor(SAMPLE_CATEGORIES[name], SAMPLE_METHODS[name]),
    });
  }
  for (const [daysAgo, name, amountMinor, person, note] of SAMPLE_PAYBACKS) {
    await addPayment(db, {
      type: "income",
      name,
      amount_minor: amountMinor,
      currency: "INR",
      payment_date: addDays(today, -daysAgo),
      payment_time: "20:05",
      note,
      tags: [],
      person,
      category_id: null,
      payment_method_id: methodIds.get("UPI") ?? null,
    });
  }
  added += SAMPLE_FOR_OTHERS.length + SAMPLE_PAYBACKS.length;

  for (const [name, type, amountMinor, frequency, daysAgo, endState] of SAMPLE_RECURRING) {
    const result = await addRecurring(
      db,
      {
        type,
        name,
        amount_minor: amountMinor,
        currency: "INR",
        note: null,
        frequency,
        start_date: addDays(today, -daysAgo),
        end_date: null,
        ...idsFor(SAMPLE_CATEGORIES[name], SAMPLE_METHODS[name]),
      },
      today
    );
    added += result.added;
    if (endState === "paused") await pauseRecurring(db, result.id, today);
    if (endState === "cancelled") await cancelRecurring(db, result.id, today);
  }

  // Your money: a starting amount, then a later correction (saved at what the app worked out
  // then, plus the unrecorded difference).
  const at = (daysAgo, hours) => {
    const [year, month, day] = addDays(today, -daysAgo).split("-").map(Number);
    return new Date(year, month - 1, day, hours, 0);
  };
  await addCheck(db, "INR", SAMPLE_START.amount, at(SAMPLE_START.daysAgo, 9));
  const { difference } = await addCheck(db, "INR", 0, at(SAMPLE_CORRECTION.daysAgo, 22));
  // Saving 0 shows how far 0 is from the app's total (difference = 0 − total): put it right.
  await db.runAsync("UPDATE balance_checks SET amount_minor = ? WHERE id = (SELECT MAX(id) FROM balance_checks)", [
    -difference + SAMPLE_CORRECTION.unrecorded,
  ]);
  return { payments: added, recurring: SAMPLE_RECURRING.length };
}
