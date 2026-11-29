// Turning a bank statement (CSV text) into payments. Plain functions with no database or
// screens, so every rule is quick to test. Money is in whole paise.
import { isRealDate, isRealTime } from "../dates";
import { parseCsv } from "./csv";

export const NAME_MAX = 100; // the longest payment name (validatePayment's limit)

// --- Is it a CSV file at all? ---

/**
 * A message if the picked file clearly isn't a CSV statement (a PDF, an Excel file...),
 * or "" if it looks like text. Checked from the file's first characters.
 */
export function notACsv(text) {
  const start = text.slice(0, 1000).toLowerCase();
  if (start.startsWith("%pdf")) {
    return "This is a PDF. Download the statement as CSV from your bank instead (look for “Download” or “Export”).";
  }
  if (start.startsWith("pk")) {
    return "This is an Excel file. Open it in Excel or Google Sheets and save it as CSV, then pick that.";
  }
  if (start.includes("<html") || start.includes("<table")) {
    return "This is a web page saved as an Excel file. Open it in Excel and save it as CSV, then pick that.";
  }
  if (text.includes("\u0000") || start.startsWith("�")) {
    return "This file isn’t text. Pick the statement saved as CSV.";
  }
  if (text.trim() === "") return "This file is empty.";
  return "";
}

// --- Finding the table and its columns ---

const filled = (row) => row.filter((cell) => cell.trim() !== "").length;

/**
 * The statement's table: the header row (the column names) and the rows under it.
 * Bank files often start with lines about the account before the table, so the header is
 * the first row with 3 or more cells that names a date; failing that, the first row with
 * 3 or more cells. Returns { header, rows, signature } or { error }.
 */
export function findTable(text) {
  const all = parseCsv(text);
  let at = all.findIndex((row) => filled(row) >= 3 && row.some((cell) => /date/i.test(cell)));
  if (at < 0) at = all.findIndex((row) => filled(row) >= 3);
  if (at < 0 || at === all.length - 1) {
    return { error: "No table was found in this file. Is it the statement, saved as CSV?" };
  }
  const header = all[at].map((cell) => cell.trim());
  return { header, rows: all.slice(at + 1), signature: tableSignature(header) };
}

/** The column names joined up, so a file with the same columns can be recognised next time. */
export function tableSignature(header) {
  return header.map((name) => name.toLowerCase().replace(/\s+/g, " ")).join("|");
}

/**
 * Which column is which, as the column numbers (0 = first), guessed from the names:
 *   { date, description, style, out, in, amount, drcr }
 * style is how money out and in are written:
 *   "split":  a "money out" column and a "money in" column (Withdrawal / Deposit)
 *   "signed": one amount column, where money out has a minus sign
 *   "drcr":   one amount column and a column saying Dr (money out) or Cr (money in)
 * A column that couldn't be guessed is -1, and you pick it on the screen.
 */
export function guessColumns(header) {
  const find = (pattern, not = /$^/) => header.findIndex((name) => pattern.test(name) && !not.test(name));
  const drcr = find(/dr\s*\/\s*cr|cr\s*\/\s*dr|debit\s*\/\s*credit|^(txn |transaction )?type$/i);
  const columns = {
    date: [
      find(/^(txn|tran|transaction|posting|value)?\s*\.?\s*date$/i, /value/i),
      find(/date/i, /value/i),
      find(/date/i),
    ].find((index) => index >= 0) ?? -1,
    description: find(/narration|description|particulars|details|remarks|transaction/i, /date|id|ref|no\.?$/i),
    out: find(/withdraw|debit|paid out|money out|^dr\.?$|\bdr amount/i, /dr\s*\/\s*cr|credit/i),
    in: find(/deposit|credit|paid in|money in|^cr\.?$|\bcr amount/i, /dr\s*\/\s*cr|debit/i),
    amount: find(/amount|^amt/i, /balance|withdraw|deposit|debit|credit|dr\b|cr\b/i),
    drcr,
  };
  if (columns.out >= 0 && columns.in >= 0) columns.style = "split";
  else if (columns.amount >= 0 && drcr >= 0) columns.style = "drcr";
  else if (columns.amount >= 0) columns.style = "signed";
  else columns.style = "split";
  return columns;
}

/** Whether every column the chosen style needs is picked. */
export function columnsComplete(columns) {
  const needed = ["date", "description", ...{ split: ["out", "in"], signed: ["amount"], drcr: ["amount", "drcr"] }[columns.style]];
  return needed.every((key) => Number.isInteger(columns[key]) && columns[key] >= 0);
}

// --- Dates and amounts, written the ways Indian banks write them ---

const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function monthNumber(word) {
  const lower = word.toLowerCase();
  return MONTHS[lower] ?? MONTHS[lower.slice(0, 3)] ?? null;
}

/**
 * A statement date as "2026-11-29", or null if it isn't one. Day first, the Indian way:
 * "29/11/2026", "29-11-26", "29.11.2026", "29 Nov 2026", "29-Nov-26", "Nov 29, 2026",
 * "2026-11-29". A time after the date ("29/11/2026 10:32") is ignored.
 */
export function parseStatementDate(text) {
  const clean = String(text ?? "").trim();
  let year, month, day, match;
  if ((match = clean.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/))) {
    [, year, month, day] = match;
  } else if ((match = clean.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/))) {
    [, day, month, year] = match;
  } else if ((match = clean.match(/^(\d{1,2})[-/. ]+([A-Za-z]{3,9})[-/., ]+(\d{4}|\d{2})\b/))) {
    [, day, , year] = match;
    month = monthNumber(match[2]);
  } else if ((match = clean.match(/^([A-Za-z]{3,9})[ .-]+(\d{1,2}),?[ .-]+(\d{4})\b/))) {
    [, , day, year] = match;
    month = monthNumber(match[1]);
  } else {
    return null;
  }
  if (!month) return null;
  const fullYear = String(year).length === 2 ? 2000 + Number(year) : Number(year);
  const key = `${fullYear}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return isRealDate(key) ? key : null;
}

/**
 * The time in a statement's date cell, as "14:05", or null if there's none:
 * "29/11/2026 10:32:11" -> "10:32", "29 Nov 2026 4:05 PM" -> "16:05". Dates have no ":",
 * so the first "h:mm" in the cell is the time.
 */
export function parseStatementTime(text) {
  const match = String(text ?? "").match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const half = match[3]?.toLowerCase();
  if (half === "pm" && hours < 12) hours += 12;
  if (half === "am" && hours === 12) hours = 0;
  const time = `${String(hours).padStart(2, "0")}:${match[2]}`;
  return isRealTime(time) ? time : null;
}

/**
 * One money cell: "1,24,950.50", "₹1,234", "-500.00", "(500.00)" (brackets mean minus),
 * "500.00 Dr" or "500 Cr" (the bank's marker in the same cell).
 * Returns { empty: true }, { invalid: true }, or { paise, negative, marker: "dr" | "cr" | null }.
 */
export function parseMoneyCell(text) {
  let clean = String(text ?? "").trim();
  if (clean === "" || clean === "-" || clean === "--") return { empty: true };
  let negative = false;
  if (/^\(.*\)$/.test(clean)) {
    negative = true;
    clean = clean.slice(1, -1);
  }
  let marker = null;
  const ending = clean.match(/\s*\b(dr|cr)\.?$/i);
  if (ending) {
    marker = ending[1].toLowerCase();
    clean = clean.slice(0, ending.index);
  }
  clean = clean.replace(/₹|rs\.?|inr/gi, "").replace(/[,\s]/g, "");
  if (clean.startsWith("-")) {
    negative = !negative;
    clean = clean.slice(1);
  } else if (clean.startsWith("+")) {
    clean = clean.slice(1);
  }
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(clean)) return { invalid: true };
  const [whole, fraction = ""] = clean.split(".");
  const paise = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  return paise === 0 ? { empty: true } : { paise, negative, marker };
}

// --- Rows to payments ---

/** "UPI/DR/4123/SWIGGY   /YESB" -> "UPI/DR/4123/SWIGGY /YESB": spaces tidied, never empty. */
function cleanDescription(text) {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  return clean === "" ? "Bank payment" : clean;
}

/**
 * Money out or in for one row, by the column style. Returns { type, amount }, { none: true }
 * (no amount in the row) or { problem }.
 */
function readMoney(row, columns) {
  if (columns.style === "split") {
    const out = parseMoneyCell(row[columns.out]);
    const inn = parseMoneyCell(row[columns.in]);
    if (out.invalid) return { problem: `the money-out amount “${row[columns.out].trim()}” isn’t a number` };
    if (inn.invalid) return { problem: `the money-in amount “${row[columns.in].trim()}” isn’t a number` };
    if (!out.empty && !inn.empty) return { problem: "it has both money out and money in" };
    if (!out.empty) return { type: "expense", amount: out.paise };
    if (!inn.empty) return { type: "income", amount: inn.paise };
    return { none: true };
  }
  const cell = parseMoneyCell(row[columns.amount]);
  if (cell.invalid) return { problem: `the amount “${row[columns.amount].trim()}” isn’t a number` };
  if (cell.empty) return { none: true };
  if (columns.style === "drcr") {
    const word = String(row[columns.drcr] ?? "").trim().toLowerCase();
    if (/^d/.test(word)) return { type: "expense", amount: cell.paise };
    if (/^c/.test(word)) return { type: "income", amount: cell.paise };
    return { problem: `the Dr/Cr column says “${String(row[columns.drcr] ?? "").trim()}”, not Dr or Cr` };
  }
  // "signed": a Dr/Cr marker in the cell wins; otherwise a minus sign means money out.
  if (cell.marker) return { type: cell.marker === "dr" ? "expense" : "income", amount: cell.paise };
  return { type: cell.negative ? "expense" : "income", amount: cell.paise };
}

/**
 * Reads every row under the header with the chosen columns. Returns
 *   payments: [{ line, date, time, type, amount, description, name, key }]
 *            (time is the time in the date cell, or null)
 *   problems: [{ line, reason }]  rows that look like payments but can't be read
 * Lines that aren't payments at all (blank lines, "Opening balance", totals with no date)
 * are left out quietly.
 *
 * key is the row's fingerprint: date|type|amount|description|n, where n counts identical
 * rows in this file (two equal chai payments on one day are 1 and 2). Reading the same
 * file again gives the same keys, which is how repeats are recognised.
 */
export function readPayments(rows, columns) {
  const payments = [];
  const problems = [];
  const seen = new Map();
  for (const row of rows) {
    if (filled(row) === 0) continue;
    const dateText = String(row[columns.date] ?? "").trim();
    const date = parseStatementDate(dateText);
    const money = readMoney(row, columns);
    if (!date) {
      // No date and no amount: a heading, a balance or a total line, not a payment.
      if (money.none || dateText === "") continue;
      problems.push({ line: row.line, reason: `the date “${dateText}” isn’t a date` });
      continue;
    }
    if (money.problem) {
      problems.push({ line: row.line, reason: money.problem });
      continue;
    }
    if (money.none) {
      problems.push({ line: row.line, reason: "it has no amount" });
      continue;
    }
    const description = cleanDescription(row[columns.description]);
    const base = `${date}|${money.type}|${money.amount}|${description.toLowerCase()}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    payments.push({
      line: row.line,
      date,
      time: parseStatementTime(dateText),
      type: money.type,
      amount: money.amount,
      description,
      name: description.slice(0, NAME_MAX),
      key: `${base}|${n}`,
    });
  }
  return { payments, problems };
}
