import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import ChoiceChips from "../components/ChoiceChips";
import { space, useStyles } from "../theme";
import { groupCategories, sortByUse } from "./tree";

/**
 * The category part of the payment form, as tappable chips:
 *   1. every main category of the payment's type (most-used first);
 *   2. once one is picked, its sub-categories (picking one is optional).
 * Tapping a picked chip again takes it off. "Search all categories" opens the list with
 * a search box, for when you know the name.
 *
 * categories: every category (from listCategories); selected: the picked one, or null
 * onPick(category or null), onSearch()
 */
export default function CategoryChips({ categories, type, selected, onPick, onSearch }) {
  const styles = useStyles(makeStyles);
  const mains = sortByUse(groupCategories(categories, type));
  // Which main category is picked: the picked one itself, or the main one of a sub-category.
  const pickedRow = selected ? categories.find((category) => category.id === selected.id) : null;
  const mainId = pickedRow ? (pickedRow.parent_id ?? pickedRow.id) : null;
  const openMain = mains.find((main) => main.id === mainId);

  function toggleMain(id) {
    if (id === mainId) onPick(null); // tapped the picked one again: no category
    else onPick(mains.find((main) => main.id === id));
  }

  function toggleSub(id) {
    if (selected && selected.id === id) onPick(openMain); // back to just the main category
    else onPick(openMain.subs.find((sub) => sub.id === id));
  }

  return (
    <View style={styles.wrap}>
      <ChoiceChips
        options={mains.map((main) => ({ id: main.id, label: main.name }))}
        selectedIds={mainId ? [mainId] : []}
        onToggle={toggleMain}
      />

      {openMain && openMain.subs.length > 0 && (
        <Animated.View entering={FadeIn.duration(200)} style={styles.subs}>
          <Text style={styles.label}>{openMain.name}: which one? (optional)</Text>
          <ChoiceChips
            options={openMain.subs.map((sub) => ({ id: sub.id, label: sub.name }))}
            selectedIds={selected && selected.id !== openMain.id ? [selected.id] : []}
            onToggle={toggleSub}
          />
        </Animated.View>
      )}

      <Pressable onPress={onSearch} accessibilityRole="button" style={styles.search}>
        <Text style={styles.searchText}>Search all categories</Text>
      </Pressable>
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  wrap: { gap: space.sm },
  subs: { gap: space.sm, paddingTop: space.xs },
  label: { fontSize: 13, fontWeight: "600", color: colours.muted },
  search: { alignSelf: "flex-start", paddingVertical: space.xs },
  searchText: { fontSize: 14, fontWeight: "600", color: colours.accent },
});
