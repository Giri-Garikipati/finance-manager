import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { addDays, dayLabel } from "../dates";
import { radius, space, useColours, useStyles } from "../theme";

/**
 * Picks a date without a calendar:   ‹   Today, 29 Nov   ›
 * The arrows go back or forward one day; tapping the date jumps back to today.
 * `value` and `today` are dates like "2026-11-29".
 */
export default function DateStepper({ value, today, onChange }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.row}>
      <Pressable
        style={styles.arrow}
        onPress={() => onChange(addDays(value, -1))}
        accessibilityRole="button"
        accessibilityLabel="One day earlier"
      >
        <Ionicons name="chevron-back" size={22} color={colours.accent} />
      </Pressable>

      <Pressable
        style={styles.middle}
        onPress={() => onChange(today)}
        accessibilityRole="button"
        accessibilityHint="Goes back to today"
      >
        <Text style={styles.date}>{dayLabel(value, today)}</Text>
        {value !== today && <Text style={styles.hint}>Tap for today</Text>}
      </Pressable>

      <Pressable
        style={styles.arrow}
        onPress={() => onChange(addDays(value, 1))}
        accessibilityRole="button"
        accessibilityLabel="One day later"
      >
        <Ionicons name="chevron-forward" size={22} color={colours.accent} />
      </Pressable>
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
  },
  arrow: { paddingVertical: space.md, paddingHorizontal: space.lg },
  middle: { flex: 1, alignItems: "center", paddingVertical: space.sm },
  date: { fontSize: 16, fontWeight: "600", color: colours.ink },
  hint: { fontSize: 12, color: colours.muted, marginTop: 2 },
});
