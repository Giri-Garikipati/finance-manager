/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { addPayment } from "../payments/paymentsDb";
import { setLastBackup } from "./backupData";
import {
  backupAgeDays,
  backupReminder,
  DEFAULT_REMINDER_DAYS,
  getRemindAfterDays,
  reminderFor,
  resetReminderForTesting,
  setRemindAfterDays,
  snoozeReminder,
} from "./reminder";

// Moments in the phone's own time zone (months count from 0, so 10 is November).
const at = (day, hours = 12, minutes = 0) => new Date(2026, 10, day, hours, minutes);
const now = at(29);
const daysAgo = (days) => at(29 - days).toISOString();

/** The rule with sensible starting answers; each test changes only what it's about. */
function remind(changes) {
  return backupReminder({
    lastBackupAt: daysAgo(3),
    now,
    remindAfterDays: 30,
    hasPayments: true,
    snoozedUntil: null,
    ...changes,
  });
}

// --- The rule ---

test("no payments yet: no banner, there's nothing to lose", () => {
  expect(remind({ lastBackupAt: null, hasPayments: false })).toBeNull();
  expect(remind({ lastBackupAt: daysAgo(90), hasPayments: false })).toBeNull();
});

test("payments but never a backup: the 'not made yet' banner", () => {
  expect(remind({ lastBackupAt: null })).toEqual({ kind: "never" });
});

test("with a 30-day limit, a 29-day-old backup is fine and a 30-day-old one gets the banner", () => {
  expect(remind({ lastBackupAt: daysAgo(29) })).toBeNull();
  expect(remind({ lastBackupAt: daysAgo(30) })).toEqual({ kind: "old", days: 30 });
  expect(remind({ lastBackupAt: daysAgo(45) })).toEqual({ kind: "old", days: 45 });
});

test.each([7, 14, 60])("a %i-day limit works the same way", (limit) => {
  expect(remind({ lastBackupAt: daysAgo(limit - 1), remindAfterDays: limit })).toBeNull();
  expect(remind({ lastBackupAt: daysAgo(limit), remindAfterDays: limit })).toEqual({ kind: "old", days: limit });
});

test("Off never shows the banner, not even without any backup", () => {
  expect(remind({ remindAfterDays: 0, lastBackupAt: null })).toBeNull();
  expect(remind({ remindAfterDays: 0, lastBackupAt: daysAgo(400) })).toBeNull();
});

test("'Not now' hides the banner for the rest of today, and it's back tomorrow", () => {
  const old = { lastBackupAt: daysAgo(40), snoozedUntil: "2026-11-30" };
  expect(remind({ ...old, now: at(29, 23, 59) })).toBeNull();
  expect(remind({ ...old, now: at(30, 0, 1) })).toEqual({ kind: "old", days: 41 });
});

test("after a new backup there's no banner, whether or not 'Not now' was tapped", () => {
  expect(remind({ lastBackupAt: now.toISOString(), snoozedUntil: "2026-11-30" })).toBeNull();
  expect(remind({ lastBackupAt: now.toISOString() })).toBeNull();
});

// --- Counting days ---

test("days are the phone's calendar days: 11:50 pm to 12:10 am is 1 day", () => {
  expect(backupAgeDays(at(28, 23, 50).toISOString(), at(29, 0, 10))).toBe(1);
  expect(backupAgeDays(at(29, 0, 10).toISOString(), at(29, 23, 50))).toBe(0);
});

test("a backup dated later than the phone's clock counts as 0 days old, so no banner", () => {
  const future = at(29 + 3).toISOString(); // the clock was moved back after the backup
  expect(backupAgeDays(future, now)).toBe(0);
  expect(remind({ lastBackupAt: future, remindAfterDays: 7 })).toBeNull();
});

// --- Settings and the database ---

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db);
  return db;
}

async function addOnePayment(db) {
  await addPayment(db, {
    type: "expense", name: "Chai and samosa", amount_minor: 6000, currency: "INR",
    payment_date: "2026-11-29", note: null, category_id: null, payment_method_id: null, tags: [],
  });
}

test("the limit is 30 days until you choose another, and your choice is saved", async () => {
  const db = await newDatabase();
  expect(await getRemindAfterDays(db)).toBe(DEFAULT_REMINDER_DAYS);

  await setRemindAfterDays(db, 14);
  expect(await getRemindAfterDays(db)).toBe(14);

  await setRemindAfterDays(db, 0);
  expect(await getRemindAfterDays(db)).toBe(0);
});

test("only the listed choices can be saved, and a damaged saved value means 30 days", async () => {
  const db = await newDatabase();
  await expect(setRemindAfterDays(db, 3)).rejects.toThrow();

  await db.runAsync("INSERT INTO settings (key, value) VALUES ('backup_reminder_days', 'soon')");
  expect(await getRemindAfterDays(db)).toBe(DEFAULT_REMINDER_DAYS);
});

test("the banner, start to finish: none, 'not made yet', none after a backup, then 'old'", async () => {
  const db = await newDatabase();
  expect(await reminderFor(db, now)).toBeNull(); // a new phone, nothing to lose

  await addOnePayment(db);
  expect(await reminderFor(db, now)).toEqual({ kind: "never" });

  await setLastBackup(db, now.toISOString());
  expect(await reminderFor(db, now)).toBeNull();
  expect(await reminderFor(db, at(29 + 30))).toEqual({ kind: "old", days: 30 });
});

test("'Not now' is saved, so the banner stays hidden today even after leaving Home", async () => {
  const db = await newDatabase();
  await addOnePayment(db);

  await snoozeReminder(db, "2026-11-29");

  expect(await reminderFor(db, at(29, 18))).toBeNull();
  expect(await reminderFor(db, at(30, 9))).toEqual({ kind: "never" });
});

test("the preview's test buttons can make the last backup old, or forget it, and undo 'Not now'", async () => {
  const db = await newDatabase();
  await addOnePayment(db);
  await setLastBackup(db, now.toISOString());
  await snoozeReminder(db, "2026-11-29");

  await resetReminderForTesting(db, daysAgo(40));
  expect(await reminderFor(db, now)).toEqual({ kind: "old", days: 40 });

  await resetReminderForTesting(db, null);
  expect(await reminderFor(db, now)).toEqual({ kind: "never" });
});

test("a new limit applies straight away: a 20-day-old backup is fine at 1 month, due at 2 weeks", async () => {
  const db = await newDatabase();
  await addOnePayment(db);
  await setLastBackup(db, daysAgo(20));
  expect(await reminderFor(db, now)).toBeNull();

  await setRemindAfterDays(db, 14);

  expect(await reminderFor(db, now)).toEqual({ kind: "old", days: 20 });
});
