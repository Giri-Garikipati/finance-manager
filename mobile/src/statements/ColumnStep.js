import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Button from "../components/Button";
import ListPicker from "../components/ListPicker";
import Segmented from "../components/Segmented";
import { dayLabel, todayKey } from "../dates";
import { formatMoney } from "../money";
import { radius, space, useColours, useStyles } from "../theme";
import { columnsComplete, readPayments } from "./readStatement";

// How a statement writes money out and in (see guessColumns in readStatement.js).
const STYLES = [
  { value: "split", label: "Two columns", colour: "accent" },
  { value: "signed", label: "Minus sign", colour: "accent" },
  { value: "drcr", label: "Dr/Cr column", colour: "accent" },
];
const STYLE_HINTS = {
  split: "Money out and money in are in separate columns, like Withdrawal and Deposit.",
  signed: "One amount column, where money out has a minus sign, like -348.00.",
  drcr: "One amount column, and another column says Dr (money out) or Cr (money in).",
};
const FIELDS = {
  split: [["out", "Money out (withdrawals)"], ["in", "Money in (deposits)"]],
  signed: [["amount", "Amount"]],
  drcr: [["amount", "Amount"], ["drcr", "Dr/Cr column"]],
};

/**
 * "Match the columns": which of the file's columns is the date, the description and the
 * money. Starts from the app's guesses; a preview shows how the first rows read.
 *
 * table: from findTable; columns: the current choice; onChange(columns); onContinue()
 */
export default function ColumnStep({ table, columns, currency, onChange, onContinue }) {
  const styles = useStyles(makeStyles);
  const [picking, setPicking] = useState(null); // [key, label] of the field being picked
  const [error, setError] = useState("");
  const firstRow = table.rows.find((row) => row.some((cell) => cell.trim() !== "")) ?? [];

  const fields = [["date", "Date"], ["description", "Description"], ...FIELDS[columns.style]];
  const preview = columnsComplete(columns) ? readPayments(table.rows, columns) : null;

  function next() {
    if (!columnsComplete(columns)) {
      const missing = fields.filter(([key]) => !(columns[key] >= 0)).map(([, label]) => label);
      setError(`Pick a column for: ${missing.join(", ")}.`);
      return;
    }
    onContinue();
  }

  return (
    <View style={styles.step}>
      <Text style={styles.body}>
        Check which column is which. The app remembers your answer for files with the same columns.
      </Text>

      {fields.slice(0, 2).map(([key, label]) => (
        <ColumnField key={key} label={label} header={table.header} index={columns[key]} onPress={() => setPicking([key, label])} />
      ))}

      <Text style={styles.label}>How is money out shown?</Text>
      <Segmented
        options={STYLES}
        value={columns.style}
        onChange={(style) => {
          onChange({ ...columns, style });
          setError("");
        }}
      />
      <Text style={styles.hint}>{STYLE_HINTS[columns.style]}</Text>

      {fields.slice(2).map(([key, label]) => (
        <ColumnField key={key} label={label} header={table.header} index={columns[key]} onPress={() => setPicking([key, label])} />
      ))}

      <View style={styles.preview}>
        <Text style={styles.label}>How the first rows read</Text>
        {preview ? (
          <>
            {preview.payments.slice(0, 3).map((payment) => (
              <View key={payment.key} style={styles.previewLine}>
                {/* The amount gets its own place, so a long description can't push it away. */}
                <Text style={styles.previewText} numberOfLines={1}>
                  {dayLabel(payment.date, todayKey())} · {payment.name}
                </Text>
                <Text style={[styles.previewAmount, payment.type === "income" && styles.good]}>
                  {payment.type === "income" ? "+" : "−"}
                  {formatMoney(payment.amount, currency)}
                </Text>
              </View>
            ))}
            {preview.payments.length === 0 && <Text style={styles.hint}>No payments found with these columns.</Text>}
            <Text style={styles.hint}>
              {preview.payments.length} {preview.payments.length === 1 ? "payment" : "payments"} found
              {preview.problems.length > 0 ? `, ${preview.problems.length} rows can’t be read` : ""}.
            </Text>
          </>
        ) : (
          <Text style={styles.hint}>Pick every column to see a preview.</Text>
        )}
      </View>

      {error !== "" && <Text style={styles.error}>{error}</Text>}
      <View style={styles.row}>
        <Button label="Continue" onPress={next} />
      </View>

      <ListPicker
        visible={picking !== null}
        title={picking ? `Which column is “${picking[1]}”?` : ""}
        options={table.header.map((name, index) => ({
          key: String(index),
          label: firstRow[index]?.trim() ? `${name || `Column ${index + 1}`}  (e.g. ${firstRow[index].trim()})` : name || `Column ${index + 1}`,
          selected: picking && columns[picking[0]] === index,
          onPress: () => {
            onChange({ ...columns, [picking[0]]: index });
            setPicking(null);
            setError("");
          },
        }))}
        onClose={() => setPicking(null)}
      />
    </View>
  );
}

/** One "this is that column" row: its label, the chosen column's name, tap to change. */
function ColumnField({ label, header, index, onPress }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const chosen = index >= 0 ? header[index] || `Column ${index + 1}` : "Pick a column";
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.field, pressed && styles.pressed]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={[styles.fieldValue, index < 0 && styles.missing]} numberOfLines={1}>
        {chosen}
      </Text>
      <Ionicons name="chevron-down" size={18} color={colours.muted} />
    </Pressable>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  step: { gap: space.md },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  label: { fontSize: 13, fontWeight: "600", color: colours.muted },
  hint: { fontSize: 13, lineHeight: 18, color: colours.muted },
  good: { color: colours.good },
  error: { fontSize: 14, fontWeight: "600", color: colours.bad },
  field: {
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
  fieldLabel: { fontSize: 15, fontWeight: "600", color: colours.ink },
  fieldValue: { flex: 1, minWidth: 0, textAlign: "right", fontSize: 15, color: colours.accent },
  missing: { color: colours.bad },
  preview: {
    gap: space.xs,
    backgroundColor: colours.surface,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: radius,
    padding: space.md,
  },
  previewLine: { flexDirection: "row", gap: space.sm },
  previewText: { flex: 1, minWidth: 0, fontSize: 14, color: colours.ink },
  previewAmount: { fontSize: 14, fontWeight: "600", color: colours.ink, fontVariant: ["tabular-nums"] },
  row: { flexDirection: "row", gap: space.sm },
});
