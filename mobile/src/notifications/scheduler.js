// Booking notifications ON THE PHONE with expo-notifications' local (on-device) part: the
// phone's own alarms, no server, no internet. The browser preview uses scheduler.web.js.
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

const CHANNEL = "repeating-payments";
const PAYBACK_CHANNEL = "paybacks";

// A payback reminder ("Mom owes you ₹840") has a button under it. Pressing it opens the app,
// which records the payback (see owed/NotificationTaps.js).
export const PAYBACK_CATEGORY = "payback";
export const RECEIVED_ACTION = "received";

// When a notification arrives while the app is open, still show it.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Whether the app may show notifications (you allowed it). */
export async function hasPermission() {
  const { status } = await Notifications.getPermissionsAsync();
  return status === "granted";
}

/** Asks "Allow notifications?" if it hasn't been answered. Returns true when allowed. */
export async function askPermission() {
  if (await hasPermission()) return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === "granted";
}

/**
 * Replaces every booked notification with `planned` (from plannedFor in rebook.js).
 * On Android they go in two channels, "Repeating payments" and "Money owed to you", which you
 * can switch off or change in the phone's settings. PRIVATE: a locked screen shows them
 * without their words unless the phone is set to show sensitive notification content.
 */
export async function bookNotifications(planned) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (Platform.OS === "android") {
    for (const [id, name] of [
      [CHANNEL, "Repeating payments"],
      [PAYBACK_CHANNEL, "Money owed to you"],
    ]) {
      await Notifications.setNotificationChannelAsync(id, {
        name,
        importance: Notifications.AndroidImportance.DEFAULT,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      });
    }
  }
  await Notifications.setNotificationCategoryAsync(PAYBACK_CATEGORY, [
    { identifier: RECEIVED_ACTION, buttonTitle: "Received the money", options: { opensAppToForeground: true } },
  ]);
  for (const notification of planned) {
    const [year, month, day] = notification.date.split("-").map(Number);
    const [hours, minutes] = notification.time.split(":").map(Number);
    const payback = notification.kind === "payback";
    await Notifications.scheduleNotificationAsync({
      identifier: notification.id,
      content: {
        title: notification.title,
        body: notification.body,
        data: notification.data ?? {},
        ...(payback && { categoryIdentifier: PAYBACK_CATEGORY }),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(year, month - 1, day, hours, minutes),
        channelId: payback ? PAYBACK_CHANNEL : CHANNEL,
      },
    });
  }
}

/** Removes every booked notification. */
export async function cancelNotifications() {
  await Notifications.cancelAllScheduledNotificationsAsync();
}
