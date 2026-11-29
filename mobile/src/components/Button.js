import { Pressable, StyleSheet, Text } from "react-native";
import { paletteColour, radius, space, useColours, useStyles } from "../theme";

/**
 * A small button: filled with `colour` (a palette name like "bad", or a colour), or plain
 * with a border when `outline` is set.
 * Used for secondary actions such as "Delete" and "Keep it"; the big Save button lives
 * in the payment form.
 */
export default function Button({ label, onPress, colour = "accent", outline = false, disabled = false }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        outline ? styles.outline : { backgroundColor: paletteColour(colours, colour) },
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.8 },
      ]}
    >
      <Text style={[styles.text, outline && { color: colours.ink }]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  button: { borderRadius: radius, paddingVertical: space.md, paddingHorizontal: space.lg },
  outline: { borderWidth: 1, borderColor: colours.line, backgroundColor: colours.surface },
  text: { color: colours.onAccent, fontSize: 15, fontWeight: "600" },
});
