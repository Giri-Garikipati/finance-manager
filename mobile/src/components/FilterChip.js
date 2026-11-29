import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { space, useColours, useStyles } from "../theme";

/**
 * A rounded filter button, like  Category ▾ . When a filter is chosen it turns blue,
 * shows the choice ("Food & dining") and gets an ✕ to clear it.
 *
 * label:   what to show ("Category", or the chosen value)
 * active:  true when a filter is chosen
 * onPress: opens the list of choices
 * onClear: clears the filter (only used when active)
 */
export default function FilterChip({ label, active, onPress, onClear }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.chip, active && styles.active]}>
      <Pressable onPress={onPress} style={styles.main} accessibilityRole="button" accessibilityLabel={`Filter: ${label}`}>
        <Text style={[styles.text, active && styles.activeText]} numberOfLines={1}>
          {label}
        </Text>
        {!active && <Ionicons name="chevron-down" size={16} color={colours.muted} />}
      </Pressable>
      {active && (
        <Pressable onPress={onClear} style={styles.clear} accessibilityRole="button" accessibilityLabel={`Clear ${label}`}>
          <Ionicons name="close" size={16} color={colours.onAccent} />
        </Pressable>
      )}
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    maxWidth: "100%",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colours.line,
    backgroundColor: colours.surface,
  },
  active: { backgroundColor: colours.accent, borderColor: colours.accent },
  main: { flexDirection: "row", alignItems: "center", gap: space.xs, paddingVertical: space.sm, paddingLeft: space.md, paddingRight: space.sm, flexShrink: 1 },
  text: { fontSize: 14, fontWeight: "600", color: colours.ink, flexShrink: 1 },
  activeText: { color: colours.onAccent },
  clear: { paddingVertical: space.sm, paddingRight: space.md, paddingLeft: space.xs },
});
