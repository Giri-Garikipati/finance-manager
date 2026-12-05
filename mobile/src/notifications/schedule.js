// Which notifications to book for repeating payments: plain functions, quick to test.
// The phone books them ahead with its own alarm system (see scheduler.js), so they go off
// even when the app is closed. No server and no internet are involved.
import { dueDatesUntil } from "../allowance/allowance";
import { addDays } from "../dates";
import { formatMoney } from "../money";

export const WINDOW_DAYS = 60; // book this far ahead; opening the app books again
export const MAX_NOTIFICATIONS = 60; // phones limit how many alarms one app may keep
export const DEFAULT_TIME = "09:00";

/**
 * The words of one notification.
 * hideAmounts: leave the amount out ("Netflix is due today"), for a lock screen others see.
 */
export function wording(recurring, hideAmounts) {
  const amount = formatMoney(recurring.amount_minor, recurring.currency);
  if (recurring.type === "income") {
    return {
      title: hideAmounts ? `${recurring.name} comes in today` : `${recurring.name}: +${amount} today`,
      body: "Money coming in. It’s added to your payments when you open the app.",
    };
  }
  return {
    title: hideAmounts ? `${recurring.name} is due today` : `${recurring.name}: ${amount} today`,
    body: "A repeating payment. It’s added to your payments when you open the app.",
  };
}

/**
 * The notifications to book: one for each due date of each active repeating payment, from
 * today up to WINDOW_DAYS ahead, at `time` ("09:00"). Paused, cancelled and ended ones get
 * none. Today's are left out once their time has passed (they'd go off at once), and so are
 * dates already caught up (the app added those payments when it opened).
 *
 * Returns [{ id, date, time, title, body }], soonest first, at most MAX_NOTIFICATIONS.
 */
export function plannedNotifications(recurringList, { today, nowTime, time = DEFAULT_TIME, hideAmounts = false }) {
  const until = addDays(today, WINDOW_DAYS);
  const planned = [];
  for (const recurring of recurringList) {
    for (const date of dueDatesUntil(recurring, until)) {
      if (date < today || (date === today && nowTime >= time)) continue;
      planned.push({ id: `repeating-${recurring.id}-${date}`, date, time, ...wording(recurring, hideAmounts) });
    }
  }
  return soonestFirst(planned);
}

/**
 * Several lists of planned notifications as one (repeating payments and payback reminders),
 * soonest first, at most MAX_NOTIFICATIONS.
 */
export function soonestFirst(...lists) {
  const all = lists.flat();
  // Same day: earlier time first, then A to Z.
  all.sort((a, b) => {
    const keyA = `${a.date} ${a.time}`;
    const keyB = `${b.date} ${b.time}`;
    return keyA < keyB ? -1 : keyA > keyB ? 1 : a.title.localeCompare(b.title);
  });
  return all.slice(0, MAX_NOTIFICATIONS);
}
