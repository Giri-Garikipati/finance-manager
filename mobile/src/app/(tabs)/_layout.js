import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router/js-tabs";
import { useColours } from "../../theme";

// The bottom tab bar. Each file in this folder (index.js, payments.js...) is one tab.
// The folder's name in brackets, "(tabs)", groups these screens without changing their
// address: the Payments tab is still "/payments".

function icon(name) {
  return ({ color, size }) => <Ionicons name={name} color={color} size={size} />;
}

export default function TabsLayout() {
  const colours = useColours();
  return (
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
      {/* Home has no title bar: its greeting takes that place. */}
      <Tabs.Screen name="index" options={{ title: "Home", headerShown: false, tabBarIcon: icon("home-outline") }} />
      <Tabs.Screen name="payments" options={{ title: "Payments", tabBarIcon: icon("list-outline") }} />
      <Tabs.Screen name="add" options={{ title: "Add", tabBarIcon: icon("add-circle-outline") }} />
      <Tabs.Screen name="subscriptions" options={{ title: "Subscriptions", tabBarIcon: icon("repeat-outline") }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: icon("settings-outline") }} />
    </Tabs>
  );
}
