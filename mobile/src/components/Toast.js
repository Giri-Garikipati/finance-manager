import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { colours, radius, space } from "../theme";

/**
 * A short message that slides in at the top of the screen, like "Saved ₹249.50 · Swiggy order".
 * The screen that shows it also decides when to hide it.
 * tone: "good" (done) or "bad" (something went wrong).
 */
export default function Toast({ message, tone = "good" }) {
  return (
    <Animated.View
      entering={FadeInUp.duration(250)}
      exiting={FadeOutUp.duration(200)}
      style={[styles.toast, tone === "bad" && styles.bad, styles.passThrough]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <Ionicons name={tone === "bad" ? "alert-circle" : "checkmark-circle"} size={20} color="#FFFFFF" />
      <Text style={styles.text}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: "absolute",
    top: space.sm,
    left: space.lg,
    right: space.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    backgroundColor: colours.ink,
    borderRadius: radius,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  bad: { backgroundColor: colours.bad },
  // Only a message: taps go through it to what's underneath (like the Expense/Income switch).
  passThrough: { pointerEvents: "none" },
  text: { flex: 1, color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
});
