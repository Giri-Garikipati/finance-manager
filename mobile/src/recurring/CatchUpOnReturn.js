import { useSQLiteContext } from "expo-sqlite";
import { useEffect } from "react";
import { AppState } from "react-native";
import { todayKey } from "../dates";
import { catchUpOnce } from "./recurringDb";

/**
 * Shows nothing. When you come back to the app (it was in the background, maybe since
 * yesterday), it adds the payments that came due meanwhile. Opening the app does the same
 * in initDatabase.
 */
export default function CatchUpOnReturn() {
  const db = useSQLiteContext();

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        catchUpOnce(db, todayKey()).catch((error) => console.error("Catch-up failed", error));
      }
    });
    return () => subscription.remove();
  }, [db]);

  return null;
}
