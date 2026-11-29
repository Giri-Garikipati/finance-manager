import { Stack } from "expo-router";
import { SQLiteProvider } from "expo-sqlite";
import { StatusBar } from "expo-status-bar";
import { DATABASE_NAME, initDatabase } from "../db/database";
import CatchUpOnReturn from "../recurring/CatchUpOnReturn";
import { colours } from "../theme";

// The frame around the whole app.
// - SQLiteProvider opens the database, brings it up to date and adds the payments recurring
//   payments owe (initDatabase) before any screen appears.
// - CatchUpOnReturn does that catch-up again whenever you come back to the app.
// - The Stack holds screens like a pile of cards: the tabs at the bottom, and screens such
//   as "change a payment" slid in on top, with a back arrow to return.

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={initDatabase}>
      <CatchUpOnReturn />
      <StatusBar style="dark" />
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
      </Stack>
    </SQLiteProvider>
  );
}
