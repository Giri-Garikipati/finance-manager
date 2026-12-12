import Ionicons from "@expo/vector-icons/Ionicons";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { radius, space, useColours, useStyles } from "../theme";

/**
 * A box that slides up from the bottom of the screen over a dimmed background, used by the
 * month and date pickers. Tapping the dimmed part, the ✕ or the phone's back button closes it.
 */
export default function Sheet({ visible, title, onClose, children }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.outside} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={styles.close}>
              <Ionicons name="close" size={24} color={colours.ink} />
            </Pressable>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colours.backdrop },
  outside: { flex: 1 },
  sheet: {
    backgroundColor: colours.surface,
    borderTopLeftRadius: radius * 1.5,
    borderTopRightRadius: radius * 1.5,
    paddingTop: space.md,
    paddingHorizontal: space.lg,
    paddingBottom: space.xl * 2,
    gap: space.md,
  },
  header: { flexDirection: "row", alignItems: "center" },
  title: { flex: 1, fontSize: 18, fontWeight: "700", color: colours.ink },
  close: { padding: space.xs },
});
