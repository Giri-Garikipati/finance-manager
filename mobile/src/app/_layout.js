import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router/js-tabs";
import { SQLiteProvider } from "expo-sqlite";
import { StatusBar } from "expo-status-bar";
import { DATABASE_NAME, initDatabase } from "../db/database";
import { colours } from "../theme";

// The frame around every screen: the database and the bottom tab bar.
// Each file in this folder (index.js, payments.js...) is one screen; this file decides
// how they're shown. SQLiteProvider opens the database and brings it up to date
// (initDatabase) before any screen appears.

function icon(name) {
  return ({ color, size }) => <Ionicons name={name} color={color} size={size} />;
}

export default function AppLayout() {
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={initDatabase}>
      <StatusBar style="dark" />
      <Tabs
        screenOptions={{
          animation: "shift", // screens slide sideways when you switch tabs
          tabBarActiveTintColor: colours.accent,
          tabBarInactiveTintColor: colours.muted,
          tabBarStyle: { backgroundColor: colours.surface, borderTopColor: colours.line },
          // A slightly shorter icon box, so the label under the icon isn't cut off.
          tabBarIconStyle: { height: 24 },
          headerStyle: { backgroundColor: colours.surface },
          headerTitleStyle: { color: colours.ink, fontWeight: "700" },
          headerShadowVisible: false,
          sceneStyle: { backgroundColor: colours.ground },
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: icon("home-outline") }} />
        <Tabs.Screen name="payments" options={{ title: "Payments", tabBarIcon: icon("list-outline") }} />
        <Tabs.Screen name="add" options={{ title: "Add", tabBarIcon: icon("add-circle-outline") }} />
        <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: icon("settings-outline") }} />
      </Tabs>
    </SQLiteProvider>
  );
}
