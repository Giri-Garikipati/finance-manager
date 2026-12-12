import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text } from "react-native";
import Animated, { FadeInDown, FadeOut } from "react-native-reanimated";
import { radius, space, useColours, useStyles } from "../theme";

/**
 * The one-line banner at the top of Home when a backup is due:
 *   ☁ No backup yet                    [Back up]  ✕
 * reminder: from reminderFor ({ kind: "never" } or { kind: "old", days }).
 * onBackUp: "Back up"; onNotNow (the ✕): hide it until tomorrow.
 */
export default function BackupReminder({ reminder, onBackUp, onNotNow }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const title =
    reminder.kind === "never"
      ? "No backup yet"
      : `Last backup ${reminder.days} ${reminder.days === 1 ? "day" : "days"} ago`;

  return (
    <Animated.View
      entering={FadeInDown.duration(300)}
      exiting={FadeOut.duration(200)}
      style={styles.banner}
      accessibilityRole="alert"
    >
      <Ionicons name="cloud-offline-outline" size={20} color={colours.bad} />
      <Text style={styles.title}>{title}</Text>
      <Pressable
        onPress={onBackUp}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>Back up</Text>
      </Pressable>
      <Pressable onPress={onNotNow} style={styles.close} accessibilityRole="button" accessibilityLabel="Not now" hitSlop={8}>
        <Ionicons name="close" size={20} color={colours.muted} />
      </Pressable>
    </Animated.View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    backgroundColor: colours.warnSoft, // a pale version of the warning colour
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.warnLine,
    paddingVertical: space.sm,
    paddingLeft: space.md,
    paddingRight: space.sm,
  },
  title: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: "600", color: colours.ink },
  button: { backgroundColor: colours.accent, borderRadius: 999, paddingVertical: space.xs + 2, paddingHorizontal: space.md },
  pressed: { opacity: 0.8 },
  buttonText: { fontSize: 14, fontWeight: "700", color: colours.onAccent },
  close: { padding: space.xs },
});
