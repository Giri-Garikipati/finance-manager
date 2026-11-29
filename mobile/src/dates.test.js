import { addDays, addMonths, dateTimeLabel, dayLabel, daysBetween, isRealDate, monthDays, monthLabel, monthOf, todayKey } from "./dates";

test("today is the phone's own calendar day, written year-month-day", () => {
  expect(todayKey(new Date(2026, 10, 9, 23, 30))).toBe("2026-11-09"); // months count from 0
});

test.each([
  ["2026-11-29", 1, "2026-11-30"],
  ["2026-11-30", 1, "2026-12-01"], // into the next month
  ["2026-12-31", 1, "2027-01-01"], // into the next year
  ["2028-03-01", -1, "2028-02-29"], // 2028 is a leap year
  ["2027-03-01", -1, "2027-02-28"], // 2027 isn't
])("%s plus %i day is %s", (start, days, result) => {
  expect(addDays(start, days)).toBe(result);
});

test.each(["2026-11-27", "2028-02-29"])("%s is a real date", (key) => {
  expect(isRealDate(key)).toBe(true);
});

test.each(["2026-02-30", "2027-02-29", "2026-13-01", "27/11/2026", "2026-11-7", "", null])(
  "%j is not a real date",
  (key) => {
    expect(isRealDate(key)).toBe(false);
  }
);

test.each([
  ["2026-11-29", "2026-11-29", "Today, 29 Nov"],
  ["2026-11-28", "2026-11-29", "Yesterday, 28 Nov"],
  ["2026-11-30", "2026-11-29", "Tomorrow, 30 Nov"],
  ["2026-11-27", "2026-11-29", "Fri, 27 Nov"],
  ["2026-11-30", "2026-12-01", "Yesterday, 30 Nov"], // across a month
  ["2026-12-31", "2027-01-01", "Yesterday, 31 Dec 2026"], // last year shows its year
  ["2025-12-31", "2026-11-29", "Wed, 31 Dec 2025"],
])("%s seen on %s reads %j", (key, today, label) => {
  expect(dayLabel(key, today)).toBe(label);
});

// --- Months ---

test("a date's month", () => {
  expect(monthOf("2026-11-27")).toBe("2026-11");
});

test.each([
  ["2026-11", 1, "2026-12"],
  ["2026-12", 1, "2027-01"], // into the next year
  ["2027-01", -1, "2026-12"], // back into last year
  ["2026-11", -12, "2025-11"],
])("%s plus %i month is %s", (month, count, result) => {
  expect(addMonths(month, count)).toBe(result);
});

test.each([
  ["2026-11", "2026-11-01", "2026-11-30"],
  ["2026-12", "2026-12-01", "2026-12-31"],
  ["2028-02", "2028-02-01", "2028-02-29"], // leap year
  ["2027-02", "2027-02-01", "2027-02-28"],
])("%s runs from %s to %s", (month, first, last) => {
  expect(monthDays(month)).toEqual({ first, last });
});

test("months are shown in full", () => {
  expect(monthLabel("2026-11")).toBe("November 2026");
  expect(monthLabel("2027-01")).toBe("January 2027");
});
test("a moment is shown with a 12-hour clock: midnight is 12 am and noon is 12 pm", () => {
  expect(dateTimeLabel(new Date(2026, 10, 29, 16, 5))).toBe("29 Nov 2026, 4:05 pm");
  expect(dateTimeLabel(new Date(2026, 10, 29, 0, 30))).toBe("29 Nov 2026, 12:30 am");
  expect(dateTimeLabel(new Date(2026, 10, 29, 12, 0))).toBe("29 Nov 2026, 12:00 pm");
});

test("days between two dates count calendar days, across months and years", () => {
  expect(daysBetween("2026-11-28", "2026-11-29")).toBe(1);
  expect(daysBetween("2026-11-29", "2026-11-29")).toBe(0);
  expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
  expect(daysBetween("2026-10-30", "2026-11-29")).toBe(30);
  expect(daysBetween("2026-11-29", "2026-11-26")).toBe(-3); // backwards gives a minus
});
