import Ionicons from "@expo/vector-icons/Ionicons";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { radius, space, useColours, useStyles } from "../theme";

/**
 * A short list that slides up from the bottom of the screen, to pick one item
 * (used by the payment method filter; the category list has its own, with search).
 *
 * options: [{ key, label, selected, onPress }]
 */
export default function ListPicker({ visible, title, options, onClose }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={styles.close}>
              <Ionicons name="close" size={24} color={colours.ink} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.list}>
            {options.map((option) => (
              <Pressable
                key={option.key}
                onPress={option.onPress}
                style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
                accessibilityRole="button"
                aria-selected={!!option.selected}
              >
                <Text style={[styles.choiceText, option.selected && styles.selectedText]}>{option.label}</Text>
                {option.selected && <Ionicons name="checkmark" size={20} color={colours.accent} />}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colours.backdrop, justifyContent: "flex-end" },
  sheet: {
    maxHeight: "70%",
    backgroundColor: colours.surface,
    borderTopLeftRadius: radius * 1.5,
    borderTopRightRadius: radius * 1.5,
    paddingTop: space.md,
  },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.lg, paddingBottom: space.sm },
  title: { flex: 1, fontSize: 18, fontWeight: "700", color: colours.ink },
  close: { padding: space.xs },
  list: { paddingBottom: space.xl * 2 },
  choice: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.md, paddingHorizontal: space.lg },
  pressed: { backgroundColor: colours.ground },
  choiceText: { flex: 1, fontSize: 16, color: colours.ink },
  selectedText: { color: colours.accent, fontWeight: "700" },
});
