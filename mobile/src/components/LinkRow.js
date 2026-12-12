import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { paletteColour, space, useColours, useStyles } from "../theme";

/**
 * One tappable line in a list card, opening a screen with the details:
 *   👛  Your money                     ₹38,298.00  ›
 * hint:   an optional small line under the title
 * value:  shown on the right; valueColour is a palette name like "good"
 * first:  the top line of its card (no divider line above it)
 */
export default function LinkRow({ icon, title, hint, value, valueColour = "ink", first = false, onPress }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, !first && styles.divider, pressed && styles.pressed]}
      accessibilityRole="button"
    >
      <View style={styles.icon}>
        <Ionicons name={icon} size={18} color={colours.accent} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {hint ? <Text style={styles.hint} numberOfLines={1}>{hint}</Text> : null}
      </View>
      {value ? (
        <Text style={[styles.value, { color: paletteColour(colours, valueColour) }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={colours.muted} />
    </Pressable>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colours.line },
  pressed: { backgroundColor: colours.ground },
  icon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colours.accentSoft, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 16, fontWeight: "600", color: colours.ink },
  hint: { fontSize: 13, color: colours.muted },
  value: { fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
