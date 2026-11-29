import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { Modal, StyleSheet, Text, TextInput, View } from "react-native";
import Button from "../components/Button";
import { colours, radius, space } from "../theme";
import { addCategory, deleteCategory, renameCategory } from "./categoriesDb";
import { CATEGORY_NAME_MAX } from "./validateCategory";

/**
 * A small box over the Categories screen to add, rename or delete one category.
 *
 * `editing` says what to do (null keeps the box closed):
 *   { type: "expense" }   add a main category of that type
 *   { parent: main }      add a sub-category to that main category
 *   { category: c }       rename or delete c (a main category comes with its `subs`)
 * onDone is called after a change is saved, so the screen can read the list again.
 */
export default function CategoryEditor({ editing, onClose, onDone }) {
  const db = useSQLiteContext();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Start fresh each time the box opens.
  useEffect(() => {
    setName(editing?.category?.name ?? "");
    setError("");
    setConfirmingDelete(false);
  }, [editing]);

  if (!editing) return null;
  const { category, parent, type } = editing;

  let title;
  if (category) title = `Edit “${category.name}”`;
  else if (parent) title = `New sub-category in ${parent.name}`;
  else title = type === "income" ? "New income category" : "New spending category";

  async function save() {
    let result;
    if (category) result = await renameCategory(db, category.id, name);
    else if (parent) result = await addCategory(db, { name, parentId: parent.id });
    else result = await addCategory(db, { name, type });

    if (result.error) setError(result.error);
    else onDone();
  }

  async function remove() {
    const result = await deleteCategory(db, category.id);
    if (result.error) setError(result.error);
    else onDone();
  }

  // What deleting would do, said before it happens.
  const subCount = category?.subs?.length ?? 0;
  const paymentCount = category?.payment_count ?? 0;
  let deleteWarning;
  if (subCount > 0) {
    deleteWarning = `It has ${subCount} ${subCount === 1 ? "sub-category" : "sub-categories"}. Delete those first.`;
  } else if (paymentCount > 0) {
    deleteWarning = `${paymentCount} ${paymentCount === 1 ? "payment uses" : "payments use"} it. They’ll be kept and become Uncategorised.`;
  } else {
    deleteWarning = "No payments use it.";
  }

  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.box}>
          <Text style={styles.title}>{title}</Text>

          <TextInput
            style={styles.input}
            value={name}
            onChangeText={(text) => {
              setName(text);
              setError("");
            }}
            placeholder="Name"
            placeholderTextColor={colours.placeholder}
            maxLength={CATEGORY_NAME_MAX}
            autoFocus
            onSubmitEditing={save}
            accessibilityLabel="Category name"
          />
          {error !== "" && <Text style={styles.error}>{error}</Text>}

          <View style={styles.row}>
            <Button label={category ? "Save name" : "Add"} onPress={save} />
            <Button label="Cancel" outline onPress={onClose} />
          </View>

          {category && (
            <View style={styles.deleteArea}>
              {confirmingDelete ? (
                <>
                  <Text style={styles.body}>
                    Delete “{category.name}”? {deleteWarning}
                  </Text>
                  <View style={styles.row}>
                    <Button label="Delete" colour={colours.bad} onPress={remove} disabled={subCount > 0} />
                    <Button label="Keep it" outline onPress={() => setConfirmingDelete(false)} />
                  </View>
                </>
              ) : (
                <View style={styles.row}>
                  <Button label="Delete category" outline onPress={() => setConfirmingDelete(true)} />
                </View>
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(20, 32, 43, 0.4)",
    justifyContent: "center",
    padding: space.lg,
  },
  box: { backgroundColor: colours.surface, borderRadius: radius * 1.5, padding: space.lg, gap: space.md },
  title: { fontSize: 18, fontWeight: "700", color: colours.ink },
  input: {
    fontSize: 16,
    color: colours.ink,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: radius,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  error: { fontSize: 13, color: colours.bad },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  deleteArea: { borderTopWidth: 1, borderTopColor: colours.line, paddingTop: space.md, gap: space.sm },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
});
