// The greeting at the top of Home.

/** "Good morning" until noon, "Good afternoon" until 5 pm, then "Good evening". `hour` is 0–23. */
export function greeting(hour) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
