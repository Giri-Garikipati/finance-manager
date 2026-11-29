import Ionicons from "@expo/vector-icons/Ionicons";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { categoryLabel } from "../categories/tree";
import Button from "../components/Button";
import { dayLabel, timeLabel, todayKey } from "../dates";
import { formatMoney } from "../money";
import { radius, space, useColours, useStyles } from "../theme";

/**
 * Checking the statement before anything is saved: every new row with a tick box and what
 * the sorting rules made of it (name, category, method), the rows that look like payments
 * already on the phone (not ticked), how many were imported before (skipped), and the rows
 * that couldn't be read. Nothing is saved until Import.
 *
 * sorted: { fresh, maybe, already, problems }; fresh and maybe rows carry
 *         name, description, category ({ id, name, parent_name } or null), methodName
 * ticked: the fingerprints (keys) of the ticked rows; onToggle(key)
 * onPickCategory(row): change a row's category
 */
export default function ReviewStep({ fileName, sorted, ticked, currency, busy, onToggle, onPickCategory, onImport, onChangeColumns }) {
  const styles = useStyles(makeStyles);
  const rows = [...sorted.fresh, ...sorted.maybe].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.line - b.line));
  const count = rows.filter((row) => ticked.has(row.key)).length;
  const withCategory = rows.filter((row) => row.category).length;
  const today = todayKey();

  return (
    <View style={styles.screen}>
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.summary}>
            <Text style={styles.fileName} numberOfLines={1}>{fileName}</Text>
            <Count icon="checkmark-circle-outline" tone="good" text={`${sorted.fresh.length} new`} />
            {rows.length > 0 && (
              <Count
                icon="folder-open-outline"
                text={`${withCategory} sorted by your rules${rows.length > withCategory ? `, ${rows.length - withCategory} with no category yet (tap to pick)` : ""}`}
              />
            )}
            {sorted.maybe.length > 0 && (
              <Count icon="help-circle-outline" tone="bad" text={`${sorted.maybe.length} may already be on your phone (not ticked)`} />
            )}
            {sorted.already.length > 0 && (
              <Count icon="repeat-outline" text={`${sorted.already.length} imported before (skipped)`} />
            )}
            {sorted.problems.length > 0 && (
              <Count icon="alert-circle-outline" tone="bad" text={`${sorted.problems.length} rows couldn’t be read (listed at the end)`} />
            )}
            <Pressable onPress={onChangeColumns} accessibilityRole="button" style={styles.linkButton}>
              <Text style={styles.link}>Change columns</Text>
            </Pressable>
          </View>
        }
        renderItem={({ item }) => (
          <Row
            row={item}
            ticked={ticked.has(item.key)}
            today={today}
            currency={currency}
            onToggle={() => onToggle(item.key)}
            onPickCategory={() => onPickCategory(item)}
          />
        )}
        ListEmptyComponent={<Text style={styles.empty}>Nothing new to import from this file.</Text>}
        ListFooterComponent={
          sorted.problems.length > 0 ? (
            <View style={styles.problems}>
              <Text style={styles.problemsTitle}>Rows that couldn’t be read</Text>
              {sorted.problems.map((problem) => (
                <Text key={problem.line} style={styles.problem}>
                  Line {problem.line}: {problem.reason}
                </Text>
              ))}
            </View>
          ) : null
        }
      />
      <View style={styles.bottom}>
        {busy ? (
          <Text style={styles.body}>Importing…</Text>
        ) : count > 0 ? (
          <Button label={`Import ${count} ${count === 1 ? "payment" : "payments"}`} onPress={onImport} />
        ) : (
          <Text style={styles.body}>Tick the payments to import.</Text>
        )}
      </View>
    </View>
  );
}

/** One line of the summary at the top, with an icon. */
function Count({ icon, text, tone }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const colour = tone === "good" ? colours.good : tone === "bad" ? colours.bad : colours.muted;
  return (
    <View style={styles.count}>
      <Ionicons name={icon} size={18} color={colour} />
      <Text style={styles.countText}>{text}</Text>
    </View>
  );
}

/**
 * One statement row: tick box, name, the bank's text (when the name came from a rule),
 * date, time and method, the category (tap to change), and what it may match on the phone.
 */
function Row({ row, ticked, today, currency, onToggle, onPickCategory }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const income = row.type === "income";
  const when = [dayLabel(row.date, today), row.time && timeLabel(row.time), row.methodName].filter(Boolean).join(" · ");
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      aria-checked={ticked}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Ionicons name={ticked ? "checkbox" : "square-outline"} size={22} color={ticked ? colours.accent : colours.muted} />
      <View style={styles.rowText}>
        <Text style={styles.rowName} numberOfLines={2}>{row.name}</Text>
        {row.name !== row.description && (
          <Text style={styles.rowBank} numberOfLines={1}>{row.description}</Text>
        )}
        <Text style={styles.rowDate}>{when}</Text>
        <Pressable
          onPress={onPickCategory}
          accessibilityRole="button"
          accessibilityLabel={`Category: ${row.category ? categoryLabel(row.category) : "none yet"}. Change`}
          style={({ pressed }) => [styles.category, !row.category && styles.noCategory, pressed && styles.pressed]}
        >
          <Ionicons name="folder-open-outline" size={14} color={row.category ? colours.accent : colours.bad} />
          <Text style={[styles.categoryText, !row.category && styles.noCategoryText]} numberOfLines={1}>
            {/* Just the category's own name ("Cafes & coffee"), like the payment history. */}
            {row.category ? row.category.name : "No category yet"}
          </Text>
          <Ionicons name="chevron-down" size={14} color={row.category ? colours.accent : colours.bad} />
        </Pressable>
        {row.match && (
          <Text style={styles.rowMatch}>
            Maybe already added: “{row.match.name}”, {dayLabel(row.match.date, today)}
          </Text>
        )}
      </View>
      <Text style={[styles.amount, income && styles.good]}>
        {income ? "+" : "−"}
        {formatMoney(row.amount, currency)}
      </Text>
    </Pressable>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  screen: { flex: 1 },
  list: { padding: space.lg, gap: space.sm, paddingBottom: space.xl },
  summary: { gap: space.sm, paddingBottom: space.sm },
  fileName: { fontSize: 13, color: colours.muted },
  count: { flexDirection: "row", alignItems: "center", gap: space.sm },
  countText: { flex: 1, fontSize: 15, color: colours.ink },
  linkButton: { alignSelf: "flex-start", paddingVertical: space.xs },
  link: { fontSize: 14, fontWeight: "600", color: colours.accent },
  body: { fontSize: 15, color: colours.muted },
  empty: { fontSize: 15, color: colours.muted, paddingVertical: space.lg },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
    backgroundColor: colours.surface,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: radius,
    padding: space.md,
  },
  pressed: { opacity: 0.7 },
  rowText: { flex: 1, minWidth: 0, gap: 3 },
  rowName: { fontSize: 15, fontWeight: "600", color: colours.ink },
  rowBank: { fontSize: 12, color: colours.muted },
  rowDate: { fontSize: 13, color: colours.muted },
  category: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: space.xs,
    maxWidth: "100%",
    backgroundColor: colours.accentSoft,
    borderRadius: 999,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    marginTop: 2,
  },
  noCategory: { backgroundColor: colours.warnSoft },
  categoryText: { flexShrink: 1, fontSize: 13, fontWeight: "600", color: colours.accent },
  noCategoryText: { color: colours.bad },
  rowMatch: { fontSize: 13, color: colours.bad },
  amount: { fontSize: 15, fontWeight: "700", color: colours.ink, fontVariant: ["tabular-nums"] },
  good: { color: colours.good },
  problems: { gap: space.xs, paddingTop: space.md },
  problemsTitle: { fontSize: 15, fontWeight: "700", color: colours.ink },
  problem: { fontSize: 14, color: colours.bad },
  bottom: {
    padding: space.lg,
    borderTopWidth: 1,
    borderTopColor: colours.line,
    backgroundColor: colours.surface,
    alignItems: "flex-start",
  },
});
