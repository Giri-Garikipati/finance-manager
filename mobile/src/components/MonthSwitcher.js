import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { addMonths, monthLabel } from "../dates";
import { space, useColours, useStyles } from "../theme";

/**
 * Picks a month:   ‹   November 2026   ›
 * The arrows go back or forward a month; tapping the name jumps back to this month.
 * `month` and `thisMonth` are written like "2026-11".
 */
export default function MonthSwitcher({ month, thisMonth, onChange }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.row}>
      <Pressable
        style={styles.arrow}
        onPress={() => onChange(addMonths(month, -1))}
        accessibilityRole="button"
        accessibilityLabel="Previous month"
      >
        <Ionicons name="chevron-back" size={24} color={colours.accent} />
      </Pressable>

      <Pressable
        style={styles.middle}
        onPress={() => onChange(thisMonth)}
        accessibilityRole="button"
        accessibilityHint="Goes back to this month"
      >
        <Text style={styles.month}>{monthLabel(month)}</Text>
        {month !== thisMonth && <Text style={styles.hint}>Tap for this month</Text>}
      </Pressable>

      <Pressable
        style={styles.arrow}
        onPress={() => onChange(addMonths(month, 1))}
        accessibilityRole="button"
        accessibilityLabel="Next month"
      >
        <Ionicons name="chevron-forward" size={24} color={colours.accent} />
      </Pressable>
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  arrow: { padding: space.sm },
  middle: { flex: 1, alignItems: "center" },
  month: { fontSize: 20, fontWeight: "700", color: colours.ink },
  hint: { fontSize: 12, color: colours.muted, marginTop: 2 },
});
