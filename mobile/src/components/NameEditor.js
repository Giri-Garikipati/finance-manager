import { useEffect, useState } from "react";
import { Modal, StyleSheet, Text, TextInput, View } from "react-native";
import { radius, space, useColours, useStyles } from "../theme";
import Button from "./Button";

/**
 * A small box over the screen to add or rename one item of a list you can edit
 * (a category, a payment method, a tag), and to delete it.
 *
 * visible:     shows the box
 * title:       like "New payment method" or "Edit “UPI”"
 * initialName: the current name when renaming; empty when adding
 * maxLength:   the longest name allowed
 * saveLabel:   the button's text, like "Add" or "Save name"
 * onSave:      called with the typed name; returns { error } to show, or {} when done
 * deletion:    null when adding; when editing, what deleting does:
 *              { label, warning, blocked, onDelete } (onDelete returns { error } or {})
 * onClose:     closes the box without saving
 */
export default function NameEditor({ visible, title, initialName = "", maxLength, saveLabel, onSave, deletion, onClose }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [name, setName] = useState(initialName);
  const [error, setError] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Start fresh each time the box opens.
  useEffect(() => {
    if (!visible) return;
    setName(initialName);
    setError("");
    setConfirmingDelete(false);
  }, [visible, initialName]);

  if (!visible) return null;

  async function save() {
    const result = await onSave(name);
    if (result?.error) setError(result.error);
  }

  async function remove() {
    const result = await deletion.onDelete();
    if (result?.error) setError(result.error);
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
            maxLength={maxLength}
            autoFocus
            onSubmitEditing={save}
            accessibilityLabel="Name"
          />
          {error !== "" && <Text style={styles.error}>{error}</Text>}

          <View style={styles.row}>
            <Button label={saveLabel} onPress={save} />
            <Button label="Cancel" outline onPress={onClose} />
          </View>

          {deletion && (
            <View style={styles.deleteArea}>
              {confirmingDelete ? (
                <>
                  <Text style={styles.body}>
                    Delete “{initialName}”? {deletion.warning}
                  </Text>
                  <View style={styles.row}>
                    <Button label="Delete" colour={colours.bad} onPress={remove} disabled={deletion.blocked} />
                    <Button label="Keep it" outline onPress={() => setConfirmingDelete(false)} />
                  </View>
                </>
              ) : (
                <View style={styles.row}>
                  <Button label={deletion.label} outline onPress={() => setConfirmingDelete(true)} />
                </View>
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colours.backdrop,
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
