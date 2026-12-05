import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import NameEditor from "../components/NameEditor";
import { deletePerson, listPeople, PERSON_NAME_MAX, renamePerson } from "../people/peopleDb";
import { radius, space, useColours, useStyles } from "../theme";

function paymentsText(count) {
  return `${count} ${count === 1 ? "payment" : "payments"}`;
}

// The People screen (opened from Settings): rename or delete the people you pay for. New
// names are added on a payment's form ("Paid for someone else"), where they're used.
export default function PeopleScreen() {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const [people, setPeople] = useState([]);
  const [editing, setEditing] = useState(null); // the person in the edit box, or null

  const load = useCallback(async () => {
    setPeople(await listPeople(db));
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

  async function save(name) {
    const result = await renamePerson(db, editing.id, name);
    if (!result.error) done();
    return result;
  }

  // Someone with payments can't be deleted: those payments would turn into your own spending.
  const deletion = editing && {
    label: "Delete name",
    warning:
      editing.payment_count === 0
        ? "No payments use it."
        : `${paymentsText(editing.payment_count)} ${editing.payment_count === 1 ? "is" : "are"} linked to this name, so it can’t be deleted. Change or delete ${editing.payment_count === 1 ? "that payment" : "those payments"} first.`,
    blocked: editing.payment_count > 0,
    onDelete: async () => {
      const result = await deletePerson(db, editing.id);
      if (!result.error) done();
      return result;
    },
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.hint}>
          The people you pay for, who pay you back later. Add a name on a payment’s form (“Paid for someone else”). Tap
          one here to rename or delete it.
        </Text>

        <View style={styles.card}>
          {people.map((person, index) => (
            <Pressable
              key={person.id}
              style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
              onPress={() => setEditing(person)}
              accessibilityRole="button"
              accessibilityLabel={`${person.name}, ${paymentsText(person.payment_count)}. Rename or delete`}
            >
              <Ionicons name="person-outline" size={18} color={colours.muted} />
              <Text style={styles.name}>{person.name}</Text>
              <Text style={styles.meta}>{paymentsText(person.payment_count)}</Text>
              <Ionicons name="create-outline" size={18} color={colours.accent} />
            </Pressable>
          ))}
          {people.length === 0 && <Text style={[styles.meta, styles.empty]}>No names yet.</Text>}
        </View>
      </ScrollView>

      <NameEditor
        visible={!!editing}
        title={editing ? `Edit “${editing.name}”` : ""}
        initialName={editing?.name ?? ""}
        maxLength={PERSON_NAME_MAX}
        saveLabel="Save name"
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
  hint: { fontSize: 13, lineHeight: 18, color: colours.muted },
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
});
