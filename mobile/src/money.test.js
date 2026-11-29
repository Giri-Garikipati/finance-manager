import { currencySymbol, formatMoney, toPaise } from "./money";

test.each([
  ["249.50", 24950],
  ["1,249.5", 124950],
  ["80", 8000],
  ["0.57", 57],
  [" 20 ", 2000],
])("toPaise(%j) is %i paise", (text, paise) => {
  expect(toPaise(text)).toBe(paise);
});

test.each(["12.345", "abc", "0", "-5", "", "1.2.3", "₹80"])("toPaise(%j) is refused", (text) => {
  expect(toPaise(text)).toBeNull();
});

test("rupees use Indian grouping (lakh and crore)", () => {
  expect(formatMoney(4500000, "INR")).toBe("₹45,000.00");
  expect(formatMoney(1234567890, "INR")).toBe("₹1,23,45,678.90");
});

test("euros", () => {
  expect(formatMoney(350, "EUR")).toBe("€3.50");
});

test("negative amounts", () => {
  expect(formatMoney(-50000, "INR")).toBe("-₹500.00");
});

test("currency symbols, with the code for any other currency", () => {
  expect(currencySymbol("INR")).toBe("₹");
  expect(currencySymbol("EUR")).toBe("€");
  expect(currencySymbol("USD")).toBe("USD");
});
