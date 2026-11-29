import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { timeLabel } from "../dates";
import { formatMoney } from "../money";
import { space, useColours, useStyles } from "../theme";

/**
 * One payment in the history: name on the left with its category (and note, if any)
 * below it, and the amount on the right. A payment added by a recurring payment (say,
 * this month's Netflix) gets a small repeat symbol.
 */
export default function PaymentRow({ payment, onPress }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const income = payment.type === "income";
  const repeats = payment.recurring_payment_id != null;
  const amount = formatMoney(payment.amount_minor, payment.currency);
  // Just the category's own name here ("Food delivery"), to keep the row short.
  const tags = (payment.tags ?? []).map((tag) => `#${tag}`).join(" ");
  const time = payment.payment_time ? timeLabel(payment.payment_time) : null; // "2:05 pm"
  const details = [time, payment.category_name ?? "Uncategorised", payment.method_name, tags, payment.note]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${payment.name}, ${income ? "received" : "spent"} ${amount}${repeats ? ", repeating" : ""}`}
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
      <Text style={[styles.amount, income && styles.income]}>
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
});
