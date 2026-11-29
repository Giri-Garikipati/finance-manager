import { useEffect, useState } from "react";
import { Modal, StyleSheet, Text, TextInput, View } from "react-native";
import Button from "../components/Button";
import { radius, space, useColours, useStyles } from "../theme";
import { KEYWORD_MAX } from "./rules";

/**
 * After you pick a category for an imported payment: "Always put payments with BLINKIT in
 * Groceries?". The word is a guess from the bank's description, and you can change it.
 *
 * keyword:      the guessed word; target: the category's label, like "Food & dining › Groceries"
 * onAlways(word): makes the rule; returns { error } to show, or {} when done
 * onClose():    "Just this one": only this payment gets the category
 */
export default function RememberRule({ visible, keyword, target, onAlways, onClose }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [word, setWord] = useState(keyword);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!visible) return;
    setWord(keyword);
    setError("");
  }, [visible, keyword]);

  if (!visible) return null;

  async function always() {
    const result = await onAlways(word);
    if (result?.error) setError(result.error);
  }

  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.box}>
          <Text style={styles.title}>Always sort it like this?</Text>
          <Text style={styles.body}>
            Put every payment whose description has this word in <Text style={styles.strong}>{target}</Text>, now
            and in future imports:
          </Text>
          <TextInput
            style={styles.input}
            value={word}
            onChangeText={(text) => {
              setWord(text);
              setError("");
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={KEYWORD_MAX}
            placeholder="A word from the description"
            placeholderTextColor={colours.placeholder}
            accessibilityLabel="Word to look for"
            onSubmitEditing={always}
          />
          {error !== "" && <Text style={styles.error}>{error}</Text>}
          <View style={styles.row}>
            <Button label="Always" onPress={always} />
            <Button label="Just this one" outline onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colours.backdrop, justifyContent: "center", padding: space.lg },
  box: { backgroundColor: colours.surface, borderRadius: radius * 1.5, padding: space.lg, gap: space.md },
  title: { fontSize: 18, fontWeight: "700", color: colours.ink },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  strong: { fontWeight: "700", color: colours.ink },
  input: {
    fontSize: 16,
    fontWeight: "600",
    color: colours.ink,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: radius,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  error: { fontSize: 13, color: colours.bad },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
