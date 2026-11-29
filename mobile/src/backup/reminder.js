// When to remind you to make a backup, and the two settings for it.
import { addDays, daysBetween, toDateKey } from "../dates";
import { countPayments } from "../payments/paymentsDb";
import { getLastBackup } from "./backupData";

// "Remind me after" in Settings. 0 means Off: never remind.
export const REMINDER_CHOICES = [
  { days: 7, label: "1 week" },
  { days: 14, label: "2 weeks" },
  { days: 30, label: "1 month" },
  { days: 60, label: "2 months" },
  { days: 0, label: "Off" },
];
export const DEFAULT_REMINDER_DAYS = 30;

const DAYS_KEY = "backup_reminder_days";
const SNOOZE_KEY = "backup_reminder_snoozed_until"; // a date like "2026-11-30"

/**
 * How many calendar days ago (on the phone's own calendar) a backup was made.
 * 0 if its date is later than now, for example after the phone's clock was moved back.
 */
export function backupAgeDays(lastBackupAt, now) {
  return Math.max(0, daysBetween(toDateKey(new Date(lastBackupAt)), toDateKey(now)));
}

/**
 * Whether Home should show the backup banner. Returns null for no banner, or
 *   { kind: "never" }       you have payments but have never made a backup;
 *   { kind: "old", days }   the last backup is `days` old, at or past the limit.
 *
 * lastBackupAt:    when the last backup was made (ISO date-time), or null
 * now:             the current moment (a Date)
 * remindAfterDays: the limit from Settings; 0 means Off
 * hasPayments:     whether there's anything to lose yet
 * snoozedUntil:    "Not now" hides the banner until this date ("2026-11-30"), or null
 */
export function backupReminder({ lastBackupAt, now, remindAfterDays, hasPayments, snoozedUntil }) {
  if (remindAfterDays === 0 || !hasPayments) return null;
  if (snoozedUntil && toDateKey(now) < snoozedUntil) return null; // dates as text sort correctly
  if (!lastBackupAt) return { kind: "never" };
  const days = backupAgeDays(lastBackupAt, now);
  return days >= remindAfterDays ? { kind: "old", days } : null;
}

// --- Settings (in the settings table) ---

async function readSetting(db, key) {
  const row = await db.getFirstAsync("SELECT value FROM settings WHERE key = ?", [key]);
  return row ? row.value : null;
}

async function saveSetting(db, key, value) {
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [key, value]
  );
}

/** The "Remind me after" limit in days (0 = Off); 30 if never chosen. */
export async function getRemindAfterDays(db) {
  const saved = await readSetting(db, DAYS_KEY); // text like "30", or null if never set
  const days = /^\d+$/.test(saved ?? "") ? Number(saved) : NaN;
  // Anything that isn't one of the choices (never set, or damaged) means the default.
  return REMINDER_CHOICES.some((choice) => choice.days === days) ? days : DEFAULT_REMINDER_DAYS;
}

/** Saves the "Remind me after" limit; only the listed choices are accepted. */
export async function setRemindAfterDays(db, days) {
  if (!REMINDER_CHOICES.some((choice) => choice.days === days)) throw new Error(`Not a reminder choice: ${days}`);
  await saveSetting(db, DAYS_KEY, String(days));
}

/** "Not now": hides the banner for the rest of `today` ("2026-11-29"); it comes back tomorrow. */
export async function snoozeReminder(db, today) {
  await saveSetting(db, SNOOZE_KEY, addDays(today, 1));
}

/** Everything backupReminder needs, read from the database. Returns its answer. */
export async function reminderFor(db, now = new Date()) {
  return backupReminder({
    lastBackupAt: await getLastBackup(db),
    now,
    remindAfterDays: await getRemindAfterDays(db),
    hasPayments: (await countPayments(db)) > 0,
    snoozedUntil: await readSetting(db, SNOOZE_KEY),
  });
}

/**
 * For trying the banner in the preview only (the Test data card): pretends the last backup
 * was made at `lastBackupAt`, or never (null), and forgets any "Not now".
 */
export async function resetReminderForTesting(db, lastBackupAt) {
  await db.runAsync("DELETE FROM settings WHERE key IN (?, ?)", ["last_backup_at", SNOOZE_KEY]);
  if (lastBackupAt) await saveSetting(db, "last_backup_at", lastBackupAt);
}
