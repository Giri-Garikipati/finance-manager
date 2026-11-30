// Books the notifications again from the repeating payments and the settings. Called when
// the app opens or comes back, and after any change to a repeating payment or a setting,
// so what's booked always matches what's saved.
import { nowTime, todayKey } from "../dates";
import { listRecurring } from "../recurring/recurringDb";
import { getNotifySettings } from "./notifyDb";
import { plannedNotifications } from "./schedule";
import { bookNotifications, cancelNotifications, hasPermission } from "./scheduler";

/** Returns the notifications now booked (empty when they're off or not allowed). */
export async function rebookNotifications(db, now = new Date()) {
  const settings = await getNotifySettings(db);
  if (!settings.on || !(await hasPermission())) {
    await cancelNotifications();
    return [];
  }
  const planned = plannedNotifications(await listRecurring(db), {
    today: todayKey(now),
    nowTime: nowTime(now),
    time: settings.time,
    hideAmounts: settings.hideAmounts,
  });
  await bookNotifications(planned);
  return planned;
}

/** rebookNotifications without stopping the caller if the phone refuses: it's logged. */
export function rebookQuietly(db) {
  rebookNotifications(db).catch((error) => console.error("Couldn't book notifications", error));
}
