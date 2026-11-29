import { Stack } from "expo-router";
import { SQLiteProvider } from "expo-sqlite";
import { StatusBar } from "expo-status-bar";
import { DATABASE_NAME, initDatabase } from "../db/database";
import { colours } from "../theme";

// The frame around the whole app.
// - SQLiteProvider opens the database and brings it up to date (initDatabase) before any
//   screen appears.
// - The Stack holds screens like a pile of cards: the tabs at the bottom, and screens such
//   as "change a payment" slid in on top, with a back arrow to return.

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={initDatabase}>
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
      </Stack>
    </SQLiteProvider>
  );
}
