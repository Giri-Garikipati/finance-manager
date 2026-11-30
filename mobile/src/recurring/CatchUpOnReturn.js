import { useSQLiteContext } from "expo-sqlite";
import { useEffect } from "react";
import { AppState } from "react-native";
import { todayKey } from "../dates";
import { rebookQuietly } from "../notifications/rebook";
import { catchUpOnce } from "./recurringDb";

/**
 * Shows nothing. When you come back to the app (it was in the background, maybe since
 * yesterday), it adds the payments that came due meanwhile. Opening the app does the same
 * in initDatabase. Both times it then books the notifications again, so they always match
 * the repeating payments (see notifications/rebook.js).
 */
export default function CatchUpOnReturn() {
  const db = useSQLiteContext();

  useEffect(() => {
    rebookQuietly(db); // the app just opened
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        catchUpOnce(db, todayKey())
          .catch((error) => console.error("Catch-up failed", error))
          .finally(() => rebookQuietly(db));
      }
    });
    return () => subscription.remove();
  }, [db]);

  return null;
}
