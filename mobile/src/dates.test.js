import { addDays, addMonths, calendarWeeks, dateTimeLabel, dayLabel, daysBetween, isRealTime, longDateLabel, nowTime, timeLabel, isRealDate, monthDays, monthInRange, monthLabel, monthOf, monthsOfYear, todayKey } from "./dates";

test("Home's greeting writes today out in full", () => {
  expect(longDateLabel("2026-12-13")).toBe("Sunday, 13 December");
  expect(longDateLabel("2027-01-01")).toBe("Friday, 1 January");
});

// --- The month and date pickers ---

test("a year has its 12 months, in order", () => {
  const months = monthsOfYear(2026);
  expect(months).toHaveLength(12);
  expect([months[0], months[11]]).toEqual(["2026-01", "2026-12"]);
});

test("months before the first or after the last allowed month can't be picked", () => {
  expect(monthInRange("2026-12", "2026-06", "2026-12")).toBe(true);
  expect(monthInRange("2026-05", "2026-06", "2026-12")).toBe(false);
  expect(monthInRange("2027-01", "2026-06", "2026-12")).toBe(false); // the future
  expect(monthInRange("2030-01", null, null)).toBe(true); // no limits
});

test("the calendar puts each day under its weekday, Sunday first", () => {
  const weeks = calendarWeeks("2026-12"); // 1 Dec 2026 is a Tuesday
  expect(weeks[0]).toEqual([null, null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
  expect(weeks[2][0]).toBe("2026-12-13"); // a Sunday
  expect(weeks[weeks.length - 1]).toEqual(["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null]);
  expect(weeks.every((week) => week.length === 7)).toBe(true);
});

test("the calendar knows short months and leap years", () => {
  const days = (month) => calendarWeeks(month).flat().filter(Boolean);
  expect(days("2026-02")).toHaveLength(28);
  expect(days("2028-02")).toHaveLength(29);
  expect(calendarWeeks("2026-02")).toHaveLength(4); // 1 Feb 2026 is a Sunday: exactly 4 rows
});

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

test("the current time is written 24-hour, with two digits each", () => {
  expect(nowTime(new Date(2026, 10, 30, 9, 5))).toBe("09:05");
  expect(nowTime(new Date(2026, 10, 30, 23, 59))).toBe("23:59");
});

test.each([
  ["14:05", "2:05 pm"],
  ["00:30", "12:30 am"],
  ["12:00", "12:00 pm"],
  ["09:05", "9:05 am"],
])("the time %j is shown as %j", (time, label) => {
  expect(timeLabel(time)).toBe(label);
});

test("only real times written HH:MM count", () => {
  expect(["00:00", "09:05", "23:59"].every(isRealTime)).toBe(true);
  expect(["24:00", "9:05", "12:60", "", null, "noon"].some(isRealTime)).toBe(false);
});

test("saved times sort correctly as plain text because they're 24-hour with two-digit hours", () => {
  const saved = ["21:10", "09:05", "13:00", "00:30"];
  expect([...saved].sort()).toEqual(["00:30", "09:05", "13:00", "21:10"]); // the right order

  // The way times are shown would sort wrongly as text: "9" comes after "1" and "2".
  const shown = saved.map(timeLabel); // ["9:10 pm", "9:05 am", "1:00 pm", "12:30 am"]
  expect([...shown].sort()).not.toEqual(["12:30 am", "9:05 am", "1:00 pm", "9:10 pm"]);
});
