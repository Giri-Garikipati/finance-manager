// The browser preview can't book phone notifications, so these do nothing: the Settings
// card shows the list of notifications that would be booked instead. The phone uses
// scheduler.js. Same functions, same results.

export async function hasPermission() {
  return true;
}

export async function askPermission() {
  return true;
}

export async function bookNotifications() {}

export async function cancelNotifications() {}

export const PAYBACK_CATEGORY = "payback";
export const RECEIVED_ACTION = "received";
