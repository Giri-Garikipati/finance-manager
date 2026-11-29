import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { listCategories } from "../categories/categoriesDb";
import CategoryEditor from "../categories/CategoryEditor";
import { groupCategories } from "../categories/tree";
import Button from "../components/Button";
import Segmented from "../components/Segmented";
import { radius, space, useColours, useStyles } from "../theme";

const TYPES = [
  { value: "expense", label: "Spending", colour: "accent" },
  { value: "income", label: "Income", colour: "good" },
];

function count(number, one, many) {
  return `${number} ${number === 1 ? one : many}`;
}

// The Categories screen (opened from Settings): see, add, rename and delete categories.
export default function CategoriesScreen() {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const [type, setType] = useState("expense");
  const [categories, setCategories] = useState([]);
  const [openId, setOpenId] = useState(null); // the main category whose sub-categories are shown
  const [editing, setEditing] = useState(null); // what the edit box is doing; see CategoryEditor

  const load = useCallback(async () => {
    setCategories(await listCategories(db));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  function done() {
    setEditing(null);
    load();
  }

  const mains = groupCategories(categories, type);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Segmented options={TYPES} value={type} onChange={setType} />
        <Text style={styles.hint}>Tap a category to see its sub-categories. Tap the pencil to rename or delete.</Text>

        {mains.map((main) => {
          const open = openId === main.id;
          // Payments in the main category itself plus those in its sub-categories.
          const payments = main.payment_count + main.subs.reduce((sum, sub) => sum + sub.payment_count, 0);
          return (
            <View key={main.id} style={styles.card}>
              <View style={styles.mainRow}>
                <Pressable
                  style={styles.mainButton}
                  onPress={() => setOpenId(open ? null : main.id)}
                  accessibilityRole="button"
                  aria-expanded={open}
                >
                  <Ionicons name={open ? "chevron-down" : "chevron-forward"} size={18} color={colours.muted} />
                  <View style={styles.text}>
                    <Text style={styles.name}>{main.name}</Text>
                    <Text style={styles.meta}>
                      {count(main.subs.length, "sub-category", "sub-categories")} · {count(payments, "payment", "payments")}
                    </Text>
                  </View>
                </Pressable>
                <Pressable
                  style={styles.edit}
                  onPress={() => setEditing({ category: main })}
                  accessibilityRole="button"
                  accessibilityLabel={`Rename or delete ${main.name}`}
                >
                  <Ionicons name="create-outline" size={20} color={colours.accent} />
                </Pressable>
              </View>

              {open && (
                <Animated.View entering={FadeIn.duration(200)}>
                  {main.subs.map((sub) => (
                    <Pressable
                      key={sub.id}
                      style={({ pressed }) => [styles.subRow, pressed && styles.pressed]}
                      onPress={() => setEditing({ category: sub })}
                      accessibilityRole="button"
                      accessibilityLabel={`${sub.name}, ${count(sub.payment_count, "payment", "payments")}. Rename or delete`}
                    >
                      <Text style={styles.subName}>{sub.name}</Text>
                      <Text style={styles.meta}>{sub.payment_count}</Text>
                      <Ionicons name="create-outline" size={18} color={colours.accent} />
                    </Pressable>
                  ))}
                  <Pressable
                    style={({ pressed }) => [styles.subRow, pressed && styles.pressed]}
                    onPress={() => setEditing({ parent: main })}
                    accessibilityRole="button"
                  >
                    <Ionicons name="add" size={18} color={colours.accent} />
                    <Text style={styles.add}>Add a sub-category</Text>
                  </Pressable>
                </Animated.View>
              )}
            </View>
          );
        })}

        <View style={styles.row}>
          <Button
            label={type === "income" ? "Add an income category" : "Add a spending category"}
            onPress={() => setEditing({ type })}
          />
        </View>
      </ScrollView>

      <CategoryEditor editing={editing} onClose={() => setEditing(null)} onDone={done} />
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xl * 2 },
  hint: { fontSize: 13, color: colours.muted },
  card: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    overflow: "hidden",
  },
  mainRow: { flexDirection: "row", alignItems: "center" },
  mainButton: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.md },
  text: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: "700", color: colours.ink },
  meta: { fontSize: 13, color: colours.muted },
  edit: { padding: space.md },
  subRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.md,
    paddingLeft: space.xl + space.lg,
    paddingRight: space.md,
    borderTopWidth: 1,
    borderTopColor: colours.line,
  },
  pressed: { backgroundColor: colours.ground },
  subName: { flex: 1, fontSize: 15, color: colours.ink },
  add: { flex: 1, fontSize: 15, fontWeight: "600", color: colours.accent },
  row: { flexDirection: "row" },
});
