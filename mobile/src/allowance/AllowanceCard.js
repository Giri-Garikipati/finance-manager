import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Button from "../components/Button";
import { dayLabel } from "../dates";
import { formatMoney, toAmountText } from "../money";
import { colours, radius, space } from "../theme";
import { dailyAllowance, parseKeepAside } from "./allowance";

/**
 * "Safe to spend today": how much you can spend per day for the rest of the month, how
 * much of today's amount is left, how it's worked out, and the keep-aside amount.
 *
 * inputs: from allowanceInputs (allowanceDb.js)
 * onSaveKeepAside(amountMinor): saves a new keep-aside amount
 */
export default function AllowanceCard({ inputs, currency, today, onSaveKeepAside }) {
  const [showHow, setShowHow] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const money = (amount) => formatMoney(amount, currency);

  const { left, perDay, leftToday } = dailyAllowance(inputs);
  const over = leftToday < 0;
  // How full the "today" bar is: what you've spent of today's amount (full when over).
  const fraction = perDay > 0 ? Math.min(inputs.spentToday / perDay, 1) : inputs.spentToday > 0 ? 1 : 0;

  function startEditing() {
    setText(inputs.keepAside > 0 ? toAmountText(inputs.keepAside) : "");
    setError("");
    setEditing(true);
  }

  async function saveKeepAside() {
    const result = parseKeepAside(text);
    if (result.error) return setError(result.error);
    await onSaveKeepAside(result.amount);
    setEditing(false);
  }

  const days = `${inputs.daysLeft} ${inputs.daysLeft === 1 ? "day" : "days"}`;

  return (
    <View style={styles.card}>
      <Text style={styles.label}>Safe to spend today</Text>
      <Text style={styles.big}>{money(perDay)}</Text>
      {left > 0 ? (
        <Text style={styles.body}>
          {money(left)} for the rest of the month, over {days} counting today.
        </Text>
      ) : (
        <Text style={[styles.body, styles.bad]}>
          Nothing is left for the rest of this month after bills
          {inputs.keepAside > 0 ? " and what you keep aside" : ""}
          {left < 0 ? `: you’re ${money(-left)} short.` : "."}
        </Text>
      )}

      <Text style={[styles.today, over && styles.bad]}>
        Spent today {money(inputs.spentToday)} ·{" "}
        {over ? `${money(-leftToday)} over today’s amount` : `${money(leftToday)} left for today`}
      </Text>
      <Progress fraction={fraction} over={over} />

      <Pressable
        style={styles.toggle}
        onPress={() => setShowHow(!showHow)}
        accessibilityRole="button"
        aria-expanded={showHow}
      >
        <Text style={styles.toggleText}>How it’s worked out</Text>
        <Ionicons name={showHow ? "chevron-up" : "chevron-down"} size={16} color={colours.accent} />
      </Pressable>

      {showHow && (
        <Animated.View entering={FadeIn.duration(200)} style={styles.how}>
          <Line label="Came in this month" amount={money(inputs.received)} />
          <Line label="+ Still coming this month" amount={money(inputs.stillComing)} />
          {inputs.upcomingIncome.map((item) => (
            <Line key={item.name} label={`${item.name} · ${datesText(item.dates, today)}`} small />
          ))}
          <Line label="− Spent before today" amount={money(inputs.spentBeforeToday)} />
          <Line label="− Still to pay this month" amount={money(inputs.stillDue)} />
          {inputs.upcomingBills.map((item) => (
            <Line key={item.name} label={`${item.name} · ${datesText(item.dates, today)}`} small />
          ))}
          <Line label="− Kept aside" amount={money(inputs.keepAside)} />
          <View style={styles.rule} />
          <Line label="= Left for the rest of the month" amount={money(left)} strong />
          <Line label={`÷ ${days} left, counting today`} amount={`${money(perDay)} a day`} strong />
          <Text style={styles.hint}>
            Rounded down, so it never promises more than you have. It’s worked out from the start of today, so
            spending less today leaves a little more for each day after.
          </Text>
        </Animated.View>
      )}

      {editing ? (
        <View style={styles.edit}>
          <Text style={styles.label}>Keep aside this month</Text>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={(value) => {
              setText(value);
              setError("");
            }}
            placeholder="0"
            placeholderTextColor={colours.placeholder}
            keyboardType="decimal-pad"
            autoFocus
            onSubmitEditing={saveKeepAside}
            accessibilityLabel="Amount to keep aside this month"
          />
          {error !== "" && <Text style={[styles.hint, styles.bad]}>{error}</Text>}
          <View style={styles.row}>
            <Button label="Save" onPress={saveKeepAside} />
            <Button label="Cancel" outline onPress={() => setEditing(false)} />
          </View>
        </View>
      ) : (
        <Pressable style={styles.keep} onPress={startEditing} accessibilityRole="button">
          <Ionicons name="lock-closed-outline" size={16} color={colours.muted} />
          <Text style={styles.keepText}>Keep aside this month: {money(inputs.keepAside)}</Text>
          <Text style={styles.toggleText}>Change</Text>
        </Pressable>
      )}
    </View>
  );
}

/** "30 Nov", or "21 Nov, 28 Nov" for a weekly payment. */
function datesText(dates, today) {
  return dates.map((date) => dayLabel(date, today).replace(/^[A-Za-z]+, /, "")).join(", ");
}

/** One line of the breakdown: words on the left, an amount on the right. */
function Line({ label, amount, small = false, strong = false }) {
  return (
    <View style={styles.line}>
      <Text style={[styles.lineLabel, small && styles.lineSmall, strong && styles.lineStrong]} numberOfLines={2}>
        {label}
      </Text>
      {amount && <Text style={[styles.lineAmount, strong && styles.lineStrong]}>{amount}</Text>}
    </View>
  );
}

/** The bar under "Spent today", growing smoothly to how much of today's amount is spent. */
function Progress({ fraction, over }) {
  const [width, setWidth] = useState(0);
  const filled = useSharedValue(0);
  useEffect(() => {
    filled.value = withTiming(width * fraction, { duration: 600 });
  }, [width, fraction, filled]);
  const animatedStyle = useAnimatedStyle(() => ({ width: filled.value }));
  return (
    <View style={styles.track} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <Animated.View style={[styles.fill, over && styles.fillOver, animatedStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    padding: space.lg,
    gap: space.sm,
  },
  label: { fontSize: 13, fontWeight: "600", color: colours.muted },
  big: { fontSize: 34, fontWeight: "700", color: colours.good, fontVariant: ["tabular-nums"] },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  bad: { color: colours.bad },
  today: { fontSize: 15, fontWeight: "600", color: colours.ink, paddingTop: space.xs },
  track: { height: 10, borderRadius: radius, backgroundColor: colours.ground, overflow: "hidden" },
  fill: { height: 10, borderRadius: radius, backgroundColor: colours.good },
  fillOver: { backgroundColor: colours.bad },
  toggle: { flexDirection: "row", alignItems: "center", gap: space.xs, paddingTop: space.xs },
  toggleText: { fontSize: 14, fontWeight: "600", color: colours.accent },
  how: { gap: space.xs, paddingTop: space.xs },
  line: { flexDirection: "row", gap: space.sm },
  lineLabel: { flex: 1, minWidth: 0, fontSize: 14, color: colours.ink },
  lineSmall: { fontSize: 13, color: colours.muted, paddingLeft: space.md },
  lineStrong: { fontWeight: "700" },
  lineAmount: { fontSize: 14, color: colours.ink, fontVariant: ["tabular-nums"] },
  rule: { height: 1, backgroundColor: colours.line, marginVertical: space.xs },
  hint: { fontSize: 13, lineHeight: 18, color: colours.muted },
  keep: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingTop: space.sm },
  keepText: { flex: 1, fontSize: 14, color: colours.muted },
  edit: { gap: space.sm, paddingTop: space.sm },
  input: {
    fontSize: 18,
    color: colours.ink,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: radius,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  row: { flexDirection: "row", gap: space.sm },
});
