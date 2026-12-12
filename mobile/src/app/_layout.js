import { Stack } from "expo-router";
import { SQLiteProvider } from "expo-sqlite";
import { StatusBar } from "expo-status-bar";
import ThemeProvider, { useScheme } from "../appearance/ThemeProvider";
import { DATABASE_NAME, initDatabase } from "../db/database";
import NotificationTaps from "../owed/NotificationTaps";
import CatchUpOnReturn from "../recurring/CatchUpOnReturn";
import { useColours } from "../theme";

// The frame around the whole app.
// - SQLiteProvider opens the database, brings it up to date and adds the payments recurring
//   payments owe (initDatabase) before any screen appears.
// - ThemeProvider picks light or dark (your choice, or the phone's) for every screen.
// - CatchUpOnReturn does that catch-up again whenever you come back to the app.
// - NotificationTaps records a payback when you press "Received the money" on a reminder.
// - The Stack holds screens like a pile of cards: the tabs at the bottom, and screens such
//   as "change a payment" slid in on top, with a back arrow to return.

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={initDatabase}>
      <CatchUpOnReturn />
      <ThemeProvider>
        <Screens />
      </ThemeProvider>
    </SQLiteProvider>
  );
}

/** All the screens, coloured with the palette in use (so this sits inside ThemeProvider). */
function Screens() {
  const colours = useColours();
  // The phone's status bar (clock, battery): dark icons on the light look, light on dark.
  const scheme = useScheme();
  return (
    <>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <NotificationTaps />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colours.surface },
          headerTitleStyle: { color: colours.ink, fontWeight: "700" },
          headerTintColor: colours.accent, // the back arrow
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colours.ground },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="payment/[id]" options={{ title: "Change payment", headerBackTitle: "Back" }} />
        <Stack.Screen name="categories" options={{ title: "Categories", headerBackTitle: "Back" }} />
        <Stack.Screen name="payment-methods" options={{ title: "Payment methods", headerBackTitle: "Back" }} />
        <Stack.Screen name="tags" options={{ title: "Tags", headerBackTitle: "Back" }} />
        <Stack.Screen name="recurring/[id]" options={{ title: "Repeating payment", headerBackTitle: "Back" }} />
        <Stack.Screen name="import" options={{ title: "Import bank statement", headerBackTitle: "Back" }} />
        <Stack.Screen name="rules" options={{ title: "Sorting rules", headerBackTitle: "Back" }} />
        <Stack.Screen name="rule/[id]" options={{ title: "Sorting rule", headerBackTitle: "Back" }} />
        <Stack.Screen name="people" options={{ title: "People", headerBackTitle: "Back" }} />
        <Stack.Screen name="your-money" options={{ title: "Your money", headerBackTitle: "Back" }} />
        <Stack.Screen name="owed" options={{ title: "Owed to you", headerBackTitle: "Back" }} />
        <Stack.Screen name="charts" options={{ title: "More charts", headerBackTitle: "Back" }} />
      </Stack>
    </>
  );
}
