// Realistic fake payments for trying the app in the preview: about three months of a
// student's spending in India. Never real data. Only the preview shows the button that
// loads them (see the Settings screen).
import { listCategories } from "../categories/categoriesDb";
import { addDays } from "../dates";
import { listMethods } from "../methods/methodsDb";
import { addPayment } from "./paymentsDb";

// [days ago, type, name, amount in paise, note, tags]. 24950 paise = Rs 249.50.
const SAMPLES = [
  [0, "expense", "Chai and samosa", 6000, null],
  [0, "expense", "Swiggy order", 34800, "Biryani with roommates", ["friends"]],
  [1, "income", "Pocket money from home", 1500000, null],
  [1, "expense", "Metro card recharge", 50000, null],
  [2, "expense", "Hostel mess fee", 450000, null],
  [3, "expense", "Blinkit groceries", 61240, null],
  [4, "expense", "Uber to college", 18600, "Missed the bus", ["college"]],
  [5, "expense", "Spotify", 11900, null],
  [6, "expense", "Zomato order", 27350, null],
  [8, "expense", "Movie tickets", 52000, "Two tickets", ["friends", "weekend"]],
  [9, "expense", "Photocopies and print-outs", 8500, "DBMS notes", ["college", "exam-week"]],
  [11, "expense", "Rapido ride", 9400, null],
  [12, "income", "Tutoring payment", 200000, "Maths, class 10"],
  [13, "expense", "Swiggy order", 21900, null],
  [15, "expense", "Mobile recharge", 29900, "28 days"],
  [16, "expense", "Amazon - phone case", 39900, null],
  [18, "expense", "Chai and samosa", 4500, null],
  [19, "expense", "Gym membership", 120000, null],
  [21, "expense", "Zomato order", 31500, null],
  [23, "expense", "Blinkit groceries", 48720, null],
  [25, "expense", "Netflix", 19900, null],
  [27, "expense", "Uber to college", 21300, null],
  [29, "expense", "Haircut", 25000, null],
  [31, "income", "Pocket money from home", 1500000, null],
  [31, "expense", "Metro card recharge", 50000, null],
  [32, "expense", "Hostel mess fee", 450000, null],
  [33, "expense", "Swiggy order", 28600, null],
  [35, "expense", "Spotify", 11900, null],
  [36, "expense", "Books - DBMS textbook", 64500, "Second-hand", ["college"]],
  [38, "expense", "Chai and samosa", 5500, null],
  [40, "income", "Freelance website project", 600000, "Portfolio site for a local bakery", ["portfolio"]],
  [41, "expense", "Blinkit groceries", 55380, null],
  [43, "expense", "Zomato order", 24900, null],
  [45, "expense", "Mobile recharge", 29900, "28 days"],
  [46, "expense", "Rapido ride", 11200, null],
  [48, "expense", "Swiggy order", 36200, "Exam week", ["exam-week"]],
  [50, "expense", "Gym membership", 120000, null],
  [52, "expense", "Electricity bill share", 42000, null],
  [55, "expense", "Netflix", 19900, null],
  [57, "expense", "Uber to college", 19800, null],
  [60, "expense", "Chai and samosa", 6000, null],
  [61, "income", "Pocket money from home", 1500000, null],
  [61, "expense", "Metro card recharge", 50000, null],
  [62, "expense", "Hostel mess fee", 450000, null],
  [64, "expense", "Zomato order", 26700, null],
  [65, "expense", "Spotify", 11900, null],
  [67, "expense", "Blinkit groceries", 52810, null],
  [69, "expense", "Movie tickets", 26000, null, ["weekend"]],
  [72, "income", "Tutoring payment", 200000, "Maths, class 10"],
  [73, "expense", "Swiggy order", 19900, null],
  [75, "expense", "Mobile recharge", 29900, "28 days"],
  [77, "expense", "Amazon - earphones", 129900, null],
  [79, "expense", "Rapido ride", 8700, null],
  [80, "expense", "Gym membership", 120000, null],
  [82, "expense", "Chai and samosa", 5000, null],
  [84, "expense", "Zomato order", 33400, null],
  [85, "expense", "Netflix", 19900, null],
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
};

/**
 * The sample payments, dated backwards from `today` so they always look recent.
 * Each has `categoryPath` ([main, sub]) and `methodName` instead of ids, because ids
 * differ per phone.
 */
export function samplePayments(today) {
  return SAMPLES.map(([daysAgo, type, name, amountMinor, note, tags = []]) => ({
    type,
    name,
    amount_minor: amountMinor,
    currency: "INR",
    payment_date: addDays(today, -daysAgo),
    note,
    tags,
    categoryPath: SAMPLE_CATEGORIES[name] ?? null,
    methodName: SAMPLE_METHODS[name] ?? null,
  }));
}

/**
 * Saves the sample payments, each with its tags in one go (addPayment uses a transaction
 * for that). Returns how many were added. A sample whose category or method was renamed or
 * deleted is saved without it.
 */
export async function loadSamplePayments(db, today) {
  const categoryIds = new Map();
  for (const category of await listCategories(db)) {
    categoryIds.set(`${category.parent_name ?? category.name}/${category.parent_name ? category.name : ""}`, category.id);
  }
  const methodIds = new Map((await listMethods(db)).map((method) => [method.name, method.id]));

  const payments = samplePayments(today);
  for (const { categoryPath, methodName, ...payment } of payments) {
    const categoryKey = categoryPath ? `${categoryPath[0]}/${categoryPath[1] ?? ""}` : null;
    await addPayment(db, {
      ...payment,
      category_id: categoryIds.get(categoryKey) ?? null,
      payment_method_id: methodIds.get(methodName) ?? null,
    });
  }
  return payments.length;
}
