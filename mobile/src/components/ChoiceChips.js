import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { space, useColours, useStyles } from "../theme";

/**
 * Tappable chips to choose from, like   Cash   UPI   Debit card .
 * Tapping a chip calls onToggle with its id; the screen decides what that means
 * (pick it, or unpick it if it was already picked). Picked chips turn blue with a tick.
 *
 * options:     [{ id, label }]
 * selectedIds: the ids that are picked
 */
export default function ChoiceChips({ options, selectedIds, onToggle }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.wrap}>
      {options.map((option) => {
        const picked = selectedIds.includes(option.id);
        return (
          <Pressable
            key={option.id}
            onPress={() => onToggle(option.id)}
            style={({ pressed }) => [styles.chip, picked && styles.picked, pressed && styles.pressed]}
            accessibilityRole="checkbox"
            aria-checked={picked}
            accessibilityLabel={option.label}
          >
            {picked && <Ionicons name="checkmark" size={16} color={colours.onAccent} />}
            <Text style={[styles.text, picked && styles.pickedText]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colours.line,
    backgroundColor: colours.surface,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  picked: { backgroundColor: colours.accent, borderColor: colours.accent },
  pressed: { opacity: 0.8 },
  text: { fontSize: 14, fontWeight: "600", color: colours.ink },
  pickedText: { color: colours.onAccent },
});
