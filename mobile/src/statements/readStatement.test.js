/** @jest-environment node */
import { guessSeparator, parseCsv } from "./csv";
import {
  columnsComplete,
  findTable,
  guessColumns,
  notACsv,
  parseMoneyCell,
  parseStatementDate,
  parseStatementTime,
  readPayments,
} from "./readStatement";

// --- CSV ---

test("cells are split at commas, and every row remembers its line number", () => {
  const rows = parseCsv("Date,Narration,Amount\n29/11/2026,Chai,60\n");
  expect(rows).toEqual([
    Object.assign(["Date", "Narration", "Amount"], { line: 1 }),
    Object.assign(["29/11/2026", "Chai", "60"], { line: 2 }),
  ]);
});

test("a quoted cell can hold commas, quotes and even a line break", () => {
  const rows = parseCsv('a,"Swiggy, Bengaluru","He said ""hi""","two\nlines",z\nnext,row');
  expect([...rows[0]]).toEqual(["a", "Swiggy, Bengaluru", 'He said "hi"', "two\nlines", "z"]);
  expect(rows[1].line).toBe(3); // the quoted line break counts
});

test("Windows line endings and Excel's invisible start mark don't get in the way", () => {
  const rows = parseCsv("﻿Date,Amount\r\n29/11/2026,60\r\n");
  expect([...rows[0]]).toEqual(["Date", "Amount"]);
  expect([...rows[1]]).toEqual(["29/11/2026", "60"]);
});

test("semicolon and tab separated files are recognised too", () => {
  expect(guessSeparator("Date;Narration;Amount\n29/11/2026;Chai;60")).toBe(";");
  expect(guessSeparator("Date\tNarration\tAmount\n29/11/2026\tChai\t60")).toBe("\t");
  expect([...parseCsv("a;b;c", ";")[0]]).toEqual(["a", "b", "c"]);
});

// --- Not a CSV ---

test.each([
  ["%PDF-1.7 ...", "PDF"],
  ["PK\u0003\u0004 ...", "Excel"],
  ["<html><body><table>", "web page"],
  ["", "empty"],
])("a file starting %j is recognised as not a CSV (%s)", (start, word) => {
  expect(notACsv(start)).toMatch(word);
});

test("a normal CSV passes the check", () => {
  expect(notACsv("Date,Narration,Amount\n")).toBe("");
});

// --- Dates ---

test.each([
  ["29/11/2026", "2026-11-29"],
  ["29-11-2026", "2026-11-29"],
  ["29.11.2026", "2026-11-29"],
  ["29/11/26", "2026-11-29"],
  ["1/2/2026", "2026-02-01"], // day first, the Indian way: 1 Feb
  ["29 Nov 2026", "2026-11-29"],
  ["29-Nov-26", "2026-11-29"],
  ["29 November 2026", "2026-11-29"],
  ["Nov 29, 2026", "2026-11-29"],
  ["2026-11-29", "2026-11-29"],
  ["29/11/2026 10:32:11", "2026-11-29"], // a time after the date is ignored
  [" 29/11/2026 ", "2026-11-29"],
])("the date %j is %s", (text, key) => {
  expect(parseStatementDate(text)).toBe(key);
});

test.each(["31/02/2026", "29/13/2026", "Opening Balance", "", "29 Smarch 2026", "11/29/2026"])(
  "%j isn't a date",
  (text) => {
    expect(parseStatementDate(text)).toBeNull();
  }
);

// --- Amounts ---

test.each([
  ["1,24,950.50", { paise: 12495050, negative: false, marker: null }], // Indian lakh commas
  ["1234", { paise: 123400, negative: false, marker: null }],
  ["₹ 1,234.5", { paise: 123450, negative: false, marker: null }],
  ["Rs. 99.99", { paise: 9999, negative: false, marker: null }],
  ["-500.00", { paise: 50000, negative: true, marker: null }],
  ["(500.00)", { paise: 50000, negative: true, marker: null }],
  ["500.00 Dr", { paise: 50000, negative: false, marker: "dr" }],
  ["2,000.00 CR", { paise: 200000, negative: false, marker: "cr" }],
])("the amount %j is read", (text, result) => {
  expect(parseMoneyCell(text)).toEqual(result);
});

test.each(["", " ", "-", "0.00", "0"])("%j means no amount", (text) => {
  expect(parseMoneyCell(text)).toEqual({ empty: true });
});

test.each(["abc", "12.345", "1.2.3"])("%j is not an amount", (text) => {
  expect(parseMoneyCell(text)).toEqual({ invalid: true });
});

// --- Finding the table and guessing columns ---

const OUT_AND_IN = [
  "Statement of account",
  "Account holder,A. Student",
  "Account number,XXXXXXXX1234",
  "",
  "Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance",
  "01/11/26,SALARY STIPEND NOV,000123,01/11/26,,15000.00,25000.00",
  "02/11/26,UPI-SWIGGY-swiggy@ybl,000124,02/11/26,348.00,,24652.00",
  "02/11/26,UPI-SWIGGY-swiggy@ybl,000125,02/11/26,348.00,,24304.00",
  "",
  "Opening Balance,,,,,,10000.00",
].join("\n");

test("the table is found below the account lines at the top", () => {
  const table = findTable(OUT_AND_IN);
  expect(table.header[0]).toBe("Date");
  expect(table.rows).toHaveLength(5);
  expect(table.signature).toBe("date|narration|chq./ref.no.|value dt|withdrawal amt.|deposit amt.|closing balance");
});

test("a file with no table says so", () => {
  expect(findTable("just one line").error).toEqual(expect.any(String));
});

test("columns are guessed from their names: money out and in in two columns", () => {
  const columns = guessColumns(findTable(OUT_AND_IN).header);
  expect(columns).toMatchObject({ date: 0, description: 1, style: "split", out: 4, in: 5 });
  expect(columnsComplete(columns)).toBe(true);
});

test("columns are guessed for one amount column with a Dr/Cr column", () => {
  const columns = guessColumns(["Txn Date", "Value Date", "Description", "Ref No", "Amount (INR)", "Dr / Cr", "Balance"]);
  expect(columns).toMatchObject({ date: 0, description: 2, style: "drcr", amount: 4, drcr: 5 });
});

test("columns are guessed for one amount column with minus signs", () => {
  const columns = guessColumns(["Transaction Date", "Details", "Amount", "Balance"]);
  expect(columns).toMatchObject({ date: 0, description: 1, style: "signed", amount: 2 });
});

test("columns that can't be guessed are left for you to pick", () => {
  const columns = guessColumns(["When", "What", "How much"]);
  expect(columns).toMatchObject({ date: -1, description: -1 });
  expect(columnsComplete(columns)).toBe(false);
});

// --- Reading payments ---

test("rows become payments: money out is spending, money in is income", () => {
  const table = findTable(OUT_AND_IN);
  const { payments, problems } = readPayments(table.rows, guessColumns(table.header));

  expect(problems).toEqual([]); // the blank line and "Opening Balance" are skipped quietly
  expect(payments.map(({ date, type, amount, name }) => [date, type, amount, name])).toEqual([
    ["2026-11-01", "income", 1500000, "SALARY STIPEND NOV"],
    ["2026-11-02", "expense", 34800, "UPI-SWIGGY-swiggy@ybl"],
    ["2026-11-02", "expense", 34800, "UPI-SWIGGY-swiggy@ybl"],
  ]);
  expect(payments[0].line).toBe(6); // its line in the file
});

test("two identical rows get different fingerprints, and reading the file again gives the same ones", () => {
  const table = findTable(OUT_AND_IN);
  const first = readPayments(table.rows, guessColumns(table.header)).payments.map((p) => p.key);
  const again = readPayments(findTable(OUT_AND_IN).rows, guessColumns(table.header)).payments.map((p) => p.key);

  expect(first[1]).toBe("2026-11-02|expense|34800|upi-swiggy-swiggy@ybl|1");
  expect(first[2]).toBe("2026-11-02|expense|34800|upi-swiggy-swiggy@ybl|2");
  expect(again).toEqual(first);
});

test("with a Dr/Cr column, Dr is money out and Cr is money in", () => {
  const text = "Txn Date,Description,Amount,Dr/Cr\n05-Nov-2026,NETFLIX,199.00,DR\n06-Nov-2026,REFUND,50.00,Cr";
  const table = findTable(text);
  const { payments } = readPayments(table.rows, guessColumns(table.header));
  expect(payments.map((p) => [p.type, p.amount])).toEqual([["expense", 19900], ["income", 5000]]);
});

test("with one amount column, a minus sign is money out, and a Dr/Cr in the cell wins", () => {
  const text = "Date,Details,Amount\n2026-11-07,Rapido,-94.00\n2026-11-08,Pocket money,2000.00\n2026-11-09,Gym,1200 Dr";
  const table = findTable(text);
  const { payments } = readPayments(table.rows, guessColumns(table.header));
  expect(payments.map((p) => [p.name, p.type, p.amount])).toEqual([
    ["Rapido", "expense", 9400],
    ["Pocket money", "income", 200000],
    ["Gym", "expense", 120000],
  ]);
});

test("rows that can't be read are listed with their line and the reason, and the rest still come through", () => {
  const text = [
    "Date,Narration,Withdrawal,Deposit",
    "03/11/2026,Chai,60.00,",
    "31/02/2026,Bad date,10.00,",
    "04/11/2026,No amount,,",
    "05/11/2026,Both,10.00,20.00",
    "06/11/2026,Words,ten,",
  ].join("\n");
  const table = findTable(text);
  const { payments, problems } = readPayments(table.rows, guessColumns(table.header));

  expect(payments.map((p) => p.name)).toEqual(["Chai"]);
  expect(problems).toEqual([
    { line: 3, reason: "the date “31/02/2026” isn’t a date" },
    { line: 4, reason: "it has no amount" },
    { line: 5, reason: "it has both money out and money in" },
    { line: 6, reason: "the money-out amount “ten” isn’t a number" },
  ]);
});

test("a very long description is cut to 100 characters for the name; an empty one gets a plain name", () => {
  const long = "X".repeat(150);
  const text = `Date,Narration,Withdrawal,Deposit\n03/11/2026,${long},60,\n04/11/2026,,70,`;
  const table = findTable(text);
  const { payments } = readPayments(table.rows, guessColumns(table.header));
  expect(payments[0].name).toHaveLength(100);
  expect(payments[1].name).toBe("Bank payment");
});

// --- The sample statements in test-files ---

function readSample(name) {
  const text = require("fs").readFileSync(require("path").join(__dirname, "../../test-files", name), "utf8");
  const table = findTable(text);
  const columns = guessColumns(table.header);
  return { columns, ...readPayments(table.rows, columns) };
}

test("every sample statement's columns are guessed without help", () => {
  for (const name of [
    "sample-statement-out-and-in.csv",
    "sample-statement-dr-cr.csv",
    "sample-statement-minus-sign.csv",
    "sample-statement-with-problems.csv",
  ]) {
    expect(columnsComplete(readSample(name).columns)).toBe(true);
  }
});

test("the sample statements read as expected", () => {
  const outAndIn = readSample("sample-statement-out-and-in.csv");
  expect(outAndIn.payments).toHaveLength(22);
  expect(outAndIn.problems).toEqual([]); // the account lines and balance lines are skipped
  expect(outAndIn.payments.filter((p) => p.type === "income").map((p) => p.amount)).toEqual([1500000, 200000]);

  expect(readSample("sample-statement-dr-cr.csv").payments).toHaveLength(7);
  expect(readSample("sample-statement-minus-sign.csv").payments.map((p) => p.type)).toEqual([
    "expense", "expense", "income", "expense", "expense",
  ]);

  const withProblems = readSample("sample-statement-with-problems.csv");
  expect(withProblems.payments).toHaveLength(3);
  expect(withProblems.problems.map((p) => p.line)).toEqual([4, 5, 6, 7]);
});

// --- Times in the date cell ---

test.each([
  ["29/11/2026 10:32:11", "10:32"],
  ["29/11/2026 09:05", "09:05"],
  ["29 Nov 2026 4:05 PM", "16:05"],
  ["29-Nov-2026 12:15 am", "00:15"],
  ["29/11/2026", null],
  ["29/11/2026 25:61", null],
])("the time in %j is %j", (text, time) => {
  expect(parseStatementTime(text)).toBe(time);
});

test("a row's time is kept, but isn't part of its fingerprint, so earlier imports still match", () => {
  const text = "Date,Narration,Withdrawal,Deposit\n29/11/2026 10:32:11,UPI-CHAI,60.00,\n30/11/2026,UPI-CHAI,60.00,";
  const table = findTable(text);
  const { payments } = readPayments(table.rows, guessColumns(table.header));
  expect(payments.map((p) => [p.date, p.time])).toEqual([["2026-11-29", "10:32"], ["2026-11-30", null]]);
  expect(payments[0].key).toBe("2026-11-29|expense|6000|upi-chai|1");
});
