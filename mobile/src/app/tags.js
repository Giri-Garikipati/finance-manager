import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import NameEditor from "../components/NameEditor";
import { TAG_NAME_MAX } from "../tags/tagRules";
import { deleteTag, listTags, renameTag } from "../tags/tagsDb";
import { radius, space, useColours, useStyles } from "../theme";

function paymentsText(count) {
  return `${count} ${count === 1 ? "payment" : "payments"}`;
}

// The Tags screen (opened from Settings): rename or delete tags. New tags are added on a
// payment's form, where they're used.
export default function TagsScreen() {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const [tags, setTags] = useState([]);
  const [editing, setEditing] = useState(null); // the tag in the edit box, or null

  const load = useCallback(async () => {
    setTags(await listTags(db));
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
    const result = await renameTag(db, editing.id, name);
    if (!result.error) done();
    return result;
  }

  const deletion = editing && {
    label: "Delete tag",
    warning:
      editing.payment_count === 0
        ? "No payments use it."
        : editing.payment_count === 1
          ? "It’ll be taken off 1 payment. The payment is kept."
          : `It’ll be taken off ${editing.payment_count} payments. The payments are kept.`,
    blocked: false,
    onDelete: async () => {
      await deleteTag(db, editing.id);
      done();
      return {};
    },
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.hint}>
          Add tags on a payment’s form. Tap one here to rename or delete it. Tags are always lowercase.
        </Text>

        <View style={styles.card}>
          {tags.map((tag, index) => (
            <Pressable
              key={tag.id}
              style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
              onPress={() => setEditing(tag)}
              accessibilityRole="button"
              accessibilityLabel={`${tag.name}, ${paymentsText(tag.payment_count)}. Rename or delete`}
            >
              <Text style={styles.name}>#{tag.name}</Text>
              <Text style={styles.meta}>{paymentsText(tag.payment_count)}</Text>
              <Ionicons name="create-outline" size={18} color={colours.accent} />
            </Pressable>
          ))}
          {tags.length === 0 && <Text style={[styles.meta, styles.empty]}>No tags yet.</Text>}
        </View>
      </ScrollView>

      <NameEditor
        visible={!!editing}
        title={editing ? `Edit “#${editing.name}”` : ""}
        initialName={editing?.name ?? ""}
        maxLength={TAG_NAME_MAX}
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
});
