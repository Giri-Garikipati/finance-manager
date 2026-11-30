// The notification settings, in the settings table.
import { isRealTime } from "../dates";
import { DEFAULT_TIME } from "./schedule";

const KEYS = { on: "notify_on", time: "notify_time", hideAmounts: "notify_hide_amounts" };

/** { on, time, hideAmounts }: off, 9:00 am and amounts shown until you change them. */
export async function getNotifySettings(db) {
  const rows = await db.getAllAsync("SELECT key, value FROM settings WHERE key IN (?, ?, ?)", [
    KEYS.on,
    KEYS.time,
    KEYS.hideAmounts,
  ]);
  const saved = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  return {
    on: saved[KEYS.on] === "1",
    time: isRealTime(saved[KEYS.time]) ? saved[KEYS.time] : DEFAULT_TIME,
    hideAmounts: saved[KEYS.hideAmounts] === "1",
  };
}

/** Saves some of the settings, like { on: true } or { time: "20:30" }. */
export async function setNotifySettings(db, changes) {
  for (const [name, value] of Object.entries(changes)) {
    if (!(name in KEYS)) throw new Error(`Not a notification setting: ${name}`);
    if (name === "time" && !isRealTime(value)) throw new Error(`Not a time: ${value}`);
    const text = name === "time" ? value : value ? "1" : "0";
    await db.runAsync(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      [KEYS[name], text]
    );
  }
}
