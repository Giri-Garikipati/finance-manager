import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useRouter } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { categoryLabel } from "../categories/tree";
import Button from "../components/Button";
import { countUncategorised, listRules, sortUncategorised } from "../rules/rulesDb";
import { radius, space, useColours, useStyles } from "../theme";

/**
 * Settings → Bank statements → Sorting rules: every rule, a search box, "Add rule", and a
 * button that sorts the payments you already have with no category.
 */
export default function RulesScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [rules, setRules] = useState([]);
  const [search, setSearch] = useState("");
  const [uncategorised, setUncategorised] = useState(0);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setRules(await listRules(db));
    setUncategorised(await countUncategorised(db));
  }, [db]);

  // Read again each time the screen comes into view, e.g. after changing a rule.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  async function sortNow() {
    const { categorised, methods } = await sortUncategorised(db);
    setMessage(
      categorised === 0 && methods === 0
        ? "No rule matched the payments without a category."
        : `Sorted ${categorised} ${categorised === 1 ? "payment" : "payments"} into categories` +
            (methods > 0 ? ` and added a payment method to ${methods}.` : ".")
    );
    await refresh();
  }

  const wanted = search.trim().toLowerCase();
  const shown = wanted
    ? rules.filter((rule) =>
        [rule.keyword, rule.label, rule.category_name, rule.category_parent_name, rule.method_name]
          .filter(Boolean)
          .some((text) => text.toLowerCase().includes(wanted))
      )
    : rules;

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={shown}
      keyExtractor={(rule) => String(rule.id)}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.body}>
            When an imported payment’s description has one of these words, it gets the rule’s category, payment
            method and name. The longest matching word wins.
          </Text>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Payments with no category</Text>
            <Text style={styles.body}>
              {uncategorised === 0
                ? "Every payment has a category."
                : `${uncategorised} ${uncategorised === 1 ? "payment has" : "payments have"} no category. The rules can sort them; categories and methods you chose are never changed.`}
            </Text>
            {uncategorised > 0 && (
              <View style={styles.row}>
                <Button label="Sort them now" onPress={sortNow} />
              </View>
            )}
            {message !== "" && <Text style={styles.message}>{message}</Text>}
          </View>

          <View style={styles.searchRow}>
            <Ionicons name="search" size={18} color={colours.muted} />
            <TextInput
              style={styles.search}
              value={search}
              onChangeText={setSearch}
              placeholder="Search rules, e.g. swiggy"
              placeholderTextColor={colours.placeholder}
              autoCorrect={false}
              accessibilityLabel="Search rules"
            />
          </View>
          <View style={styles.row}>
            <Button label="Add rule" onPress={() => router.push("/rule/new")} />
          </View>
          <Text style={styles.count}>
            {shown.length} {shown.length === 1 ? "rule" : "rules"}
          </Text>
        </View>
      }
      renderItem={({ item }) => <RuleRow rule={item} onPress={() => router.push(`/rule/${item.id}`)} />}
      ListEmptyComponent={<Text style={styles.body}>No rule has “{search.trim()}”.</Text>}
    />
  );
}

/** One rule: its word, and what it gives ("Food delivery · UPI · shows as “Swiggy”"). */
function RuleRow({ rule, onPress }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const gives = [
    rule.category_id
      ? categoryLabel({ name: rule.category_name, parent_name: rule.category_parent_name })
      : null,
    rule.method_name,
    rule.label ? `shows as “${rule.label}”` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.rule, pressed && styles.pressed]}>
      <View style={styles.ruleText}>
        <Text style={styles.keyword}>{rule.keyword}</Text>
        <Text style={styles.gives} numberOfLines={2}>{gives || "Does nothing yet: its category was deleted"}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colours.muted} />
    </Pressable>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  content: { padding: space.lg, gap: space.sm, paddingBottom: space.xl * 2 },
  header: { gap: space.md, paddingBottom: space.sm },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  card: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    padding: space.lg,
    gap: space.sm,
  },
  cardTitle: { fontSize: 17, fontWeight: "700", color: colours.ink },
  message: { fontSize: 14, fontWeight: "600", color: colours.good },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    backgroundColor: colours.surface,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: radius,
    paddingHorizontal: space.md,
  },
  search: { flex: 1, minWidth: 0, fontSize: 16, color: colours.ink, paddingVertical: space.md },
  count: { fontSize: 13, color: colours.muted },
  rule: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    backgroundColor: colours.surface,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: radius,
    padding: space.md,
  },
  pressed: { backgroundColor: colours.ground },
  ruleText: { flex: 1, minWidth: 0, gap: 2 },
  keyword: { fontSize: 15, fontWeight: "700", color: colours.ink },
  gives: { fontSize: 13, color: colours.muted },
});
