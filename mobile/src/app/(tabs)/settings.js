import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import ComingSoon from "../../components/ComingSoon";
import TestDataCard from "../../payments/TestDataCard";
import { colours, radius, space } from "../../theme";

export default function SettingsScreen() {
  const router = useRouter();

  return (
    <ComingSoon
      step={6}
      title="Backups and settings"
      description="Export a password-protected backup file to move your data to a new phone, and import it there."
    >
      {/* The lists you can change yourself. Payment methods and tags join this card next. */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Your lists</Text>
        <Pressable
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}
          onPress={() => router.push("/categories")}
          accessibilityRole="button"
        >
          <Ionicons name="pricetags-outline" size={20} color={colours.accent} />
          <View style={styles.text}>
            <Text style={styles.linkTitle}>Categories</Text>
            <Text style={styles.linkHint}>Add, rename or delete categories and sub-categories</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colours.muted} />
        </Pressable>
      </View>

      {/* __DEV__ is true only in the preview, so this card never appears on your phone. */}
      {__DEV__ && <TestDataCard />}
    </ComingSoon>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    overflow: "hidden",
  },
  cardTitle: { fontSize: 17, fontWeight: "700", color: colours.ink, padding: space.lg, paddingBottom: space.sm },
  link: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  pressed: { backgroundColor: colours.ground },
  text: { flex: 1, minWidth: 0 },
  linkTitle: { fontSize: 16, fontWeight: "600", color: colours.ink },
  linkHint: { fontSize: 13, color: colours.muted },
});
