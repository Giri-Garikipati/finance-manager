import Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import CategoryPicker from "../../categories/CategoryPicker";
import { categoryLabel } from "../../categories/tree";
import Button from "../../components/Button";
import ChoiceChips from "../../components/ChoiceChips";
import { listMethods } from "../../methods/methodsDb";
import { KEYWORD_MAX, LABEL_MAX } from "../../rules/rules";
import { addRule, deleteRule, listRules, updateRule } from "../../rules/rulesDb";
import { radius, space, useColours, useStyles } from "../../theme";

/**
 * Adding a sorting rule (/rule/new) or changing one (/rule/12): the word to look for, and
 * the category, payment method and name it gives. Any of the three can be left empty, but
 * not all of them.
 */
export default function RuleScreen() {
  const { id } = useLocalSearchParams();
  const isNew = id === "new";
  const db = useSQLiteContext();
  const router = useRouter();
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState(null); // { id, name, parent_name } or null
  const [methodId, setMethodId] = useState(null);
  const [label, setLabel] = useState("");
  const [methods, setMethods] = useState([]);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    async function load() {
      setMethods(await listMethods(db));
      if (isNew) return;
      const rule = (await listRules(db)).find((one) => one.id === Number(id));
      if (!rule) {
        setError("This rule doesn’t exist any more.");
        return;
      }
      setKeyword(rule.keyword);
      setCategory(rule.category_id ? { id: rule.category_id, name: rule.category_name, parent_name: rule.category_parent_name } : null);
      setMethodId(rule.payment_method_id);
      setLabel(rule.label ?? "");
    }
    load();
  }, [db, id, isNew]);

  async function save() {
    const input = { keyword, categoryId: category?.id ?? null, methodId, label };
    const result = isNew ? await addRule(db, input) : await updateRule(db, Number(id), input);
    if (result.error) return setError(result.error);
    router.back();
  }

  async function remove() {
    await deleteRule(db, Number(id));
    router.back();
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.field}>
        <Text style={styles.label}>Word in the description</Text>
        <TextInput
          style={styles.input}
          value={keyword}
          onChangeText={(text) => {
            setKeyword(text);
            setError("");
          }}
          placeholder="e.g. SWIGGY"
          placeholderTextColor={colours.placeholder}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={KEYWORD_MAX}
          accessibilityLabel="Word in the description"
        />
        <Text style={styles.hint}>
          Capital letters and punctuation don’t matter, but it must be a whole word: OLA matches “UPI/OLA/Ride”, not
          “COCA COLA”. It can be more than one word, like SWIGGY INSTAMART.
        </Text>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Category</Text>
        <Pressable onPress={() => setPicking(true)} accessibilityRole="button" style={({ pressed }) => [styles.picker, pressed && styles.pressed]}>
          <Text style={[styles.pickerText, !category && styles.none]} numberOfLines={1}>
            {category ? categoryLabel(category) : "None"}
          </Text>
          <Ionicons name="chevron-down" size={18} color={colours.muted} />
        </Pressable>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Payment method</Text>
        <ChoiceChips
          options={methods.map((method) => ({ id: method.id, label: method.name }))}
          selectedIds={methodId ? [methodId] : []}
          onToggle={(picked) => {
            setMethodId(methodId === picked ? null : picked);
            setError("");
          }}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Shows as (optional)</Text>
        <TextInput
          style={styles.input}
          value={label}
          onChangeText={(text) => {
            setLabel(text);
            setError("");
          }}
          placeholder="e.g. Swiggy"
          placeholderTextColor={colours.placeholder}
          maxLength={LABEL_MAX}
          accessibilityLabel="Name imported payments get"
        />
        <Text style={styles.hint}>The name imported payments get. The bank’s text is kept in the note.</Text>
      </View>

      {error !== "" && <Text style={styles.error}>{error}</Text>}
      <View style={styles.row}>
        <Button label={isNew ? "Add rule" : "Save rule"} onPress={save} />
        <Button label="Cancel" outline onPress={() => router.back()} />
      </View>

      {!isNew && (
        <View style={styles.deleteArea}>
          {confirmingDelete ? (
            <>
              <Text style={styles.hint}>Delete this rule? Payments it already sorted keep their category.</Text>
              <View style={styles.row}>
                <Button label="Delete" colour="bad" onPress={remove} />
                <Button label="Keep it" outline onPress={() => setConfirmingDelete(false)} />
              </View>
            </>
          ) : (
            <View style={styles.row}>
              <Button label="Delete rule" outline onPress={() => setConfirmingDelete(true)} />
            </View>
          )}
        </View>
      )}

      <CategoryPicker
        visible={picking}
        title="Category for this word"
        types={["expense", "income"]}
        selectedId={category?.id}
        extraChoices={[
          {
            key: "none",
            label: "No category",
            selected: !category,
            onPress: () => {
              setCategory(null);
              setPicking(false);
            },
          },
        ]}
        onPick={(picked) => {
          setCategory(picked);
          setPicking(false);
          setError("");
        }}
        onClose={() => setPicking(false)}
      />
    </ScrollView>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xl * 2 },
  field: { gap: space.sm },
  label: { fontSize: 13, fontWeight: "600", color: colours.muted },
  hint: { fontSize: 13, lineHeight: 18, color: colours.muted },
  input: {
    fontSize: 16,
    color: colours.ink,
    backgroundColor: colours.surface,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: radius,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  picker: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    backgroundColor: colours.surface,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: radius,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  pressed: { backgroundColor: colours.ground },
  pickerText: { flex: 1, minWidth: 0, fontSize: 16, color: colours.ink },
  none: { color: colours.muted },
  error: { fontSize: 14, fontWeight: "600", color: colours.bad },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  deleteArea: { borderTopWidth: 1, borderTopColor: colours.line, paddingTop: space.md, gap: space.sm },
});
