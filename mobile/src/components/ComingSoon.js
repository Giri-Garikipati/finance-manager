import { ScrollView, StyleSheet, Text, View } from "react-native";
import { colours, radius, space } from "../theme";

/**
 * A placeholder for a screen that a later step builds.
 * Anything placed inside it (children) is shown below the card.
 */
export default function ComingSoon({ title, step, description, children }) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.badge}>Step {step}</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{description}</Text>
      </View>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  content: { padding: space.lg, gap: space.md },
  card: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    padding: space.lg,
    gap: space.sm,
  },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: colours.accentSoft,
    color: colours.accent,
    fontWeight: "600",
    fontSize: 12,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: "hidden",
  },
  title: { fontSize: 20, fontWeight: "700", color: colours.ink },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
});
