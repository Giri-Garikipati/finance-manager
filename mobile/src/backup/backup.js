// The two things the Backup card does, built from the pieces in this folder:
// making a backup file, and restoring from one. No screens here, so they're easy to test.
import { toDateKey, todayKey } from "../dates";
import { catchUpOnce } from "../recurring/recurringDb";
import { checkBackupData, readBackupData, restoreBackupData } from "./backupData";
import { BackupError, lockText, unlockText } from "./lock";

export const FILE_EXTENSION = ".fmbackup";

/**
 * "finance-backup-2026-11-29-1842.fmbackup": the phone's own day and time (18:42), so two
 * backups made on the same day get different names and the second can't replace the first.
 */
export function backupFileName(now) {
  const time = `${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
  return `finance-backup-${toDateKey(now)}-${time}${FILE_EXTENSION}`;
}

/**
 * Copies the whole database and locks it with `password`.
 * Returns { fileText, fileName, createdAt } for saving. (The screen remembers the backup
 * date only once the file has been handed over, with setLastBackup.)
 * options: only for tests (a faster scrypt).
 */
export async function makeBackup(db, password, now = new Date(), options) {
  const data = await readBackupData(db);
  const createdAt = now.toISOString();
  const fileText = await lockText(JSON.stringify(data), password, createdAt, options);
  return { fileText, fileName: backupFileName(now), createdAt };
}

/**
 * Unlocks a backup file and checks what's inside, without changing anything on the phone.
 * Returns the backup data (for countItems and restoreBackup). Throws BackupError.
 */
export async function openBackup(fileText, password) {
  const text = await unlockText(fileText, password);
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError("This backup file is damaged.");
  }
  checkBackupData(data);
  return data;
}

/**
 * Replaces everything on the phone with the backup's data (all or nothing), then adds the
 * payments that repeating payments owe since the backup, like when the app opens.
 * createdAt: when the backup was made; it becomes "last backup".
 */
export async function restoreBackup(db, data, createdAt, today = todayKey()) {
  // If the app is just adding payments that came due (it does when it comes back to the
  // front, for example after picking the file), let that finish first.
  await catchUpOnce(db, today);
  await restoreBackupData(db, data, createdAt);
  await catchUpOnce(db, today);
}
