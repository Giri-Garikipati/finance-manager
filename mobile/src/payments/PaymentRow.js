import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { timeLabel } from "../dates";
import { formatMoney } from "../money";
import { space, useColours, useStyles } from "../theme";

/**
 * One payment in the history: name on the left with its category (and note, if any)
 * below it, and the amount on the right. A payment added by a recurring payment (say,
 * this month's Netflix) gets a small repeat symbol.
 * A payment for someone else ("For Mom · owed") or their payback ("Paid back by Mom") gets
 * a person symbol and a grey amount: it isn't counted as your own spending or income.
 * owed: for a payment for someone, whether they still owe you (some of) it.
 */
export default function PaymentRow({ payment, owed = false, onPress }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const income = payment.type === "income";
  const repeats = payment.recurring_payment_id != null;
  const amount = formatMoney(payment.amount_minor, payment.currency);
  // Just the category's own name here ("Food delivery"), to keep the row short.
  const tags = (payment.tags ?? []).map((tag) => `#${tag}`).join(" ");
  const time = payment.payment_time ? timeLabel(payment.payment_time) : null; // "2:05 pm"
  const person = payment.person_name ?? null;
  const personText = person && (income ? `Paid back by ${person}` : `For ${person} · ${owed ? "owed" : "paid back"}`);
  // A payment for someone shows its category only if it has one ("Uncategorised" is just noise there).
  const category = payment.category_name ?? (person ? null : "Uncategorised");
  const details = [time, personText, category, payment.method_name, tags, payment.note].filter(Boolean).join(" · ");

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${payment.name}, ${income ? "received" : "spent"} ${amount}${repeats ? ", repeating" : ""}${personText ? `, ${personText}` : ""}`}
      accessibilityHint="Opens it to change or delete"
    >
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {payment.name}
        </Text>
        <Text style={styles.note} numberOfLines={1}>
          {details}
        </Text>
      </View>
      {repeats && <Ionicons name="repeat" size={16} color={colours.muted} />}
      {person && <Ionicons name="person-outline" size={16} color={colours.muted} />}
      <Text style={[styles.amount, income && styles.income, person && styles.notCounted]}>
        {income ? "+" : ""}
        {amount}
      </Text>
    </Pressable>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    backgroundColor: colours.surface,
  },
  pressed: { backgroundColor: colours.ground },
  text: { flex: 1, minWidth: 0 }, // minWidth 0 lets a long name shorten with "…" instead of pushing the amount off
  name: { fontSize: 16, fontWeight: "600", color: colours.ink },
  note: { fontSize: 13, color: colours.muted, marginTop: 2 },
  amount: { fontSize: 16, fontWeight: "700", color: colours.ink, fontVariant: ["tabular-nums"] },
  income: { color: colours.good },
  notCounted: { color: colours.muted }, // for someone else: not your own spending or income
});
