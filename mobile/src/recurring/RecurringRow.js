import { Pressable, StyleSheet, Text, View } from "react-native";
import { dayLabel } from "../dates";
import { formatMoney } from "../money";
import { space, useStyles } from "../theme";

const FREQUENCY_LABELS = { weekly: "Weekly", monthly: "Monthly", yearly: "Yearly" };
const UNITS = { weekly: "week", monthly: "month", yearly: "year" };

/** When it's next due, in words: "Monthly · next: Fri, 5 Dec", "Monthly · paused" or "Monthly · ended". */
export function scheduleText(item, today) {
  if (item.status === "cancelled") return "Cancelled";
  if (item.status === "paused") return `${FREQUENCY_LABELS[item.frequency]} · paused`;
  if (item.end_date && item.next_due_date > item.end_date) return `${FREQUENCY_LABELS[item.frequency]} · ended`;
  return `${FREQUENCY_LABELS[item.frequency]} · next: ${dayLabel(item.next_due_date, today)}`;
}

/**
 * One recurring payment on the Subscriptions tab: name and schedule, and its price.
 * Tapping it opens its own screen (onPress).
 */
export default function RecurringRow({ item, today, onPress }) {
  const styles = useStyles(makeStyles);
  const income = item.type === "income";
  const amount = formatMoney(item.amount_minor, item.currency);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${amount} a ${UNITS[item.frequency]}, ${scheduleText(item, today)}`}
      accessibilityHint="Opens it to change, pause or cancel"
    >
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.detail} numberOfLines={1}>
          {scheduleText(item, today)}
        </Text>
      </View>
      <Text style={[styles.amount, income && styles.income]}>
        {income ? "+" : ""}
        {amount}
        <Text style={styles.unit}> /{UNITS[item.frequency]}</Text>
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
  text: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: "600", color: colours.ink },
  detail: { fontSize: 13, color: colours.muted, marginTop: 2 },
  amount: { fontSize: 16, fontWeight: "700", color: colours.ink, fontVariant: ["tabular-nums"] },
  income: { color: colours.good },
  unit: { fontSize: 13, fontWeight: "400", color: colours.muted },
});
