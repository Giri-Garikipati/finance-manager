import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Button from "../components/Button";
import NameEditor from "../components/NameEditor";
import { addMethod, deleteMethod, listMethods, METHOD_NAME_MAX, renameMethod } from "../methods/methodsDb";
import { radius, space, useColours, useStyles } from "../theme";

function paymentsText(count) {
  return `${count} ${count === 1 ? "payment" : "payments"}`;
}

// The Payment methods screen (opened from Settings): see, add, rename and delete methods.
export default function PaymentMethodsScreen() {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const [methods, setMethods] = useState([]);
  // What the edit box is doing: null (closed), { adding: true }, or { method } to rename/delete.
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    setMethods(await listMethods(db));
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

  const method = editing?.method ?? null;

  async function save(name) {
    const result = method ? await renameMethod(db, method.id, name) : await addMethod(db, name);
    if (!result.error) done();
    return result;
  }

  const deletion = method && {
    label: "Delete payment method",
    warning:
      method.payment_count === 0
        ? "No payments use it."
        : method.payment_count === 1
          ? "1 payment uses it. It’ll be kept, with no payment method."
          : `${method.payment_count} payments use it. They’ll be kept, with no payment method.`,
    blocked: false,
    onDelete: async () => {
      await deleteMethod(db, method.id);
      done();
      return {};
    },
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.hint}>How you pay. Tap one to rename or delete it.</Text>

        <View style={styles.card}>
          {methods.map((item, index) => (
            <Pressable
              key={item.id}
              style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
              onPress={() => setEditing({ method: item })}
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${paymentsText(item.payment_count)}. Rename or delete`}
            >
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>{paymentsText(item.payment_count)}</Text>
              <Ionicons name="create-outline" size={18} color={colours.accent} />
            </Pressable>
          ))}
          {methods.length === 0 && <Text style={[styles.meta, styles.empty]}>No payment methods yet.</Text>}
        </View>

        <View style={styles.buttons}>
          <Button label="Add a payment method" onPress={() => setEditing({ adding: true })} />
        </View>
      </ScrollView>

      <NameEditor
        visible={!!editing}
        title={method ? `Edit “${method.name}”` : "New payment method"}
        initialName={method?.name ?? ""}
        maxLength={METHOD_NAME_MAX}
        saveLabel={method ? "Save name" : "Add"}
        onSave={save}
        deletion={deletion}
        onClose={() => setEditing(null)}
      />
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
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.md, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colours.line },
  pressed: { backgroundColor: colours.ground },
  name: { flex: 1, fontSize: 16, fontWeight: "600", color: colours.ink },
  meta: { fontSize: 13, color: colours.muted },
  empty: { padding: space.lg },
  buttons: { flexDirection: "row" },
});
