// Shows nothing. When you press a payback reminder's "Received the money" button, the app
// opens and this records the payback ("Mom paid back ₹840"), then shows Home with a message.
// Tapping the reminder itself just opens Home, where "Owed to you" is.
// (The browser preview has no notifications: NotificationTaps.web.js does nothing.)
import * as Notifications from "expo-notifications";
import { router, useRootNavigationState } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useRef } from "react";
import { formatMoney } from "../money";
import { rebookQuietly } from "../notifications/rebook";
import { RECEIVED_ACTION } from "../notifications/scheduler";
import { recordPayback } from "./owedDb";

export default function NotificationTaps() {
  const db = useSQLiteContext();
  // The last notification you tapped (or pressed a button on), even one that opened the app.
  const response = Notifications.useLastNotificationResponse();
  const navigation = useRootNavigationState(); // has a key once the screens are ready
  const handled = useRef(new Set()); // so one press is never recorded twice

  useEffect(() => {
    if (!response || !navigation?.key) return;
    const { request, date } = response.notification;
    const key = `${request.identifier}|${date}|${response.actionIdentifier}`;
    if (handled.current.has(key)) return;
    handled.current.add(key);
    handleTap(db, response).catch((error) => console.error("Couldn't handle the notification", error));
  }, [db, response, navigation?.key]);

  return null;
}

async function handleTap(db, response) {
  const { request } = response.notification;
  const data = request.content.data ?? {};
  // Forget this press first, so opening the app again later never handles it a second time.
  await Notifications.clearLastNotificationResponseAsync();
  if (data.kind !== "payback") return; // a repeating payment's notification: opening the app is enough

  const params = { at: String(Date.now()) };
  if (response.actionIdentifier === RECEIVED_ACTION) {
    // At most what they owe now, so an old notification can't record too much.
    const saved = await recordPayback(db, { personId: data.personId, currency: data.currency, amount: data.amount });
    params.message = saved
      ? `Recorded: ${saved.name} ${formatMoney(saved.amount_minor, saved.currency)}`
      : "Nothing was owed any more, so nothing was added.";
    await Notifications.dismissNotificationAsync(request.identifier).catch(() => {});
    rebookQuietly(db); // fewer (or no) reminders now
  }
  router.navigate({ pathname: "/", params });
}
