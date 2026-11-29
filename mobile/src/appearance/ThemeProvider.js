import { useSQLiteContext } from "expo-sqlite";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import { darkColours, lightColours, ThemeContext } from "../theme";
import { DEFAULT_APPEARANCE, resolveScheme } from "./appearance";
import { getAppearance, setAppearance } from "./appearanceDb";

const AppearanceContext = createContext(null);

/**
 * Gives every screen the colours in use (through ThemeContext, see theme.js), and the
 * Settings switch your choice (through useAppearance).
 * useColorScheme() is React Native's way to ask the phone "light or dark?"; it updates by
 * itself when you change the phone's theme.
 */
export default function ThemeProvider({ children }) {
  const db = useSQLiteContext();
  const phoneScheme = useColorScheme();
  const [appearance, setChoice] = useState(null); // null until read from the database

  useEffect(() => {
    getAppearance(db).then(setChoice);
  }, [db]);

  const scheme = resolveScheme(appearance ?? DEFAULT_APPEARANCE, phoneScheme);
  const theme = useMemo(
    () => ({ scheme, colours: scheme === "dark" ? darkColours : lightColours }),
    [scheme]
  );
  const choice = useMemo(
    () => ({
      appearance: appearance ?? DEFAULT_APPEARANCE,
      async choose(value) {
        setChoice(value); // change straight away
        await setAppearance(db, value);
      },
    }),
    [appearance, db]
  );

  // Wait for the saved choice (a moment), so the app doesn't open light and then turn dark.
  if (appearance === null) return null;
  return (
    <AppearanceContext.Provider value={choice}>
      <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
    </AppearanceContext.Provider>
  );
}

/** The light/dark choice and a way to change it: { appearance, choose(value) }. */
export function useAppearance() {
  return useContext(AppearanceContext);
}

/** "light" or "dark": the look in use right now. */
export function useScheme() {
  return useContext(ThemeContext).scheme;
}
