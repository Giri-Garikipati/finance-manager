import Ionicons from "@expo/vector-icons/Ionicons";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { radius, space, useColours, useStyles } from "../theme";
import { listCategories } from "./categoriesDb";
import { categoryLabel, groupCategories, searchCategories } from "./tree";

/**
 * A list of categories that slides up from the bottom of the screen, to pick one.
 * It reads the categories each time it opens, so a category added in Settings shows up.
 *
 * types:        which lists to show: ["expense"] on the form, both for the history filter
 * extraChoices: rows shown above the categories, like "No category":
 *               [{ key, label, selected, onPress }]
 * selectedId:   the category to mark with a tick
 * onPick:       called with the chosen category ({ id, name, type, parent_name, ... })
 */
export default function CategoryPicker({ visible, title, types, extraChoices = [], selectedId, onPick, onClose }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!visible) return;
    setSearch("");
    listCategories(db).then(setCategories);
  }, [visible, db]);

  const shown = categories.filter((category) => types.includes(category.type));
  const searching = search.trim() !== "";
  const matches = searchCategories(shown, search);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={styles.close}>
              <Ionicons name="close" size={24} color={colours.ink} />
            </Pressable>
          </View>

          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={colours.muted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search categories"
              placeholderTextColor={colours.placeholder}
              autoCorrect={false}
              accessibilityLabel="Search categories"
            />
          </View>

          <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
            {!searching &&
              extraChoices.map((choice) => (
                <Choice key={choice.key} label={choice.label} selected={choice.selected} onPress={choice.onPress} />
              ))}

            {searching &&
              matches.map((category) => (
                <Choice
                  key={category.id}
                  label={categoryLabel(category)}
                  selected={category.id === selectedId}
                  onPress={() => onPick(category)}
                />
              ))}
            {searching && matches.length === 0 && (
              <Text style={styles.empty}>No category called “{search.trim()}”.</Text>
            )}

            {!searching &&
              types.map((type) => (
                <View key={type}>
                  {types.length > 1 && <Text style={styles.heading}>{type === "expense" ? "Spending" : "Income"}</Text>}
                  {groupCategories(shown, type).map((main) => (
                    <View key={main.id}>
                      <Choice label={main.name} main selected={main.id === selectedId} onPress={() => onPick(main)} />
                      {main.subs.map((sub) => (
                        <Choice
                          key={sub.id}
                          label={sub.name}
                          sub
                          selected={sub.id === selectedId}
                          onPress={() => onPick(sub)}
                        />
                      ))}
                    </View>
                  ))}
                </View>
              ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** One row in the list. Main categories are bold; sub-categories are moved in a little. */
function Choice({ label, selected, onPress, main = false, sub = false }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.choice, sub && styles.sub, pressed && styles.pressed]}
      accessibilityRole="button"
      aria-selected={!!selected}
    >
      <Text style={[styles.choiceText, main && styles.mainText, selected && styles.selectedText]} numberOfLines={1}>
        {label}
      </Text>
      {selected && <Ionicons name="checkmark" size={20} color={colours.accent} />}
    </Pressable>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colours.backdrop, justifyContent: "flex-end" },
  sheet: {
    height: "85%",
    backgroundColor: colours.surface,
    borderTopLeftRadius: radius * 1.5,
    borderTopRightRadius: radius * 1.5,
    paddingTop: space.md,
  },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.lg },
  title: { flex: 1, fontSize: 18, fontWeight: "700", color: colours.ink },
  close: { padding: space.xs },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    margin: space.lg,
    marginBottom: space.sm,
    backgroundColor: colours.ground,
    borderRadius: radius,
    paddingHorizontal: space.md,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 16, color: colours.ink, paddingVertical: space.md },
  list: { paddingBottom: space.xl * 2 },
  heading: {
    fontSize: 13,
    fontWeight: "700",
    color: colours.muted,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.xs,
  },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  sub: { paddingLeft: space.xl + space.lg },
  pressed: { backgroundColor: colours.ground },
  choiceText: { flex: 1, fontSize: 16, color: colours.ink },
  mainText: { fontWeight: "700" },
  selectedText: { color: colours.accent },
  empty: { fontSize: 15, color: colours.muted, padding: space.lg },
});
