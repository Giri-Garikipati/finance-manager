// Books the notifications again from what's saved: repeating payments, and reminders for
// money people owe you. Called when the app opens or comes back, and after any change to a
// repeating payment, a payment for someone, or a setting, so what's booked always matches.
import { nowTime, todayKey } from "../dates";
import { paybackReminders } from "../owed/owed";
import { listOwed } from "../owed/owedDb";
import { listRecurring } from "../recurring/recurringDb";
import { getNotifySettings } from "./notifyDb";
import { plannedNotifications, soonestFirst, WINDOW_DAYS } from "./schedule";
import { bookNotifications, cancelNotifications, hasPermission } from "./scheduler";

/** Every notification to book with these settings, soonest first (see soonestFirst). */
export async function plannedFor(db, settings, now = new Date()) {
  const options = {
    today: todayKey(now),
    nowTime: nowTime(now),
    time: settings.time,
    hideAmounts: settings.hideAmounts,
  };
  return soonestFirst(
    plannedNotifications(await listRecurring(db), options),
    paybackReminders(await listOwed(db), { ...options, windowDays: WINDOW_DAYS })
  );
}

/** Returns the notifications now booked (empty when they're off or not allowed). */
export async function rebookNotifications(db, now = new Date()) {
  const settings = await getNotifySettings(db);
  if (!settings.on || !(await hasPermission())) {
    await cancelNotifications();
    return [];
  }
  const planned = await plannedFor(db, settings, now);
  await bookNotifications(planned);
  return planned;
}

/** rebookNotifications without stopping the caller if the phone refuses: it's logged. */
export function rebookQuietly(db) {
  rebookNotifications(db).catch((error) => console.error("Couldn't book notifications", error));
}
