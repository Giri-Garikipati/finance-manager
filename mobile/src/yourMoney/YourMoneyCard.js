import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import Button from "../components/Button";
import { monthLabel } from "../dates";
import { formatMoney } from "../money";
import { radius, space, useColours, useStyles } from "../theme";
import BalanceEditor from "./BalanceEditor";

/**
 * Home's "Your money": all the money you have now, made of what was left from earlier
 * months plus this month so far, and what people owe you on top. Before you've told the app
 * what you have, it asks for that instead.
 *
 * money:       from yourMoney (yourMoneyDb.js)
 * owed:        from listOwed, in this currency (shown as "plus owed to you")
 * onOpen:      opens the month-by-month screen
 * onSaveCheck: saves "I have this much now"; returns { difference }
 */
export default function YourMoneyCard({ money, owed, currency, onOpen, onSaveCheck }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState(null);
  const show = (amount) => formatMoney(amount, currency);
  const thisMonth = money.months[money.months.length - 1];

  async function save(amount) {
    const first = !money.checked;
    const { difference } = await onSaveCheck(amount);
    setEditing(false);
    setMessage(checkMessage(first, difference, thisMonth.month, show));
  }

  if (editing) {
    return (
      <View style={styles.card}>
        <Text style={styles.label}>Your money</Text>
        <BalanceEditor currency={currency} first={!money.checked} onSave={save} onCancel={() => setEditing(false)} />
      </View>
    );
  }

  if (!money.checked) {
    return (
      <View style={styles.card}>
        <Text style={styles.label}>Your money</Text>
        <Text style={styles.body}>
          Tell the app how much money you have now (bank, cash and wallets). It then keeps a running total, with each
          month’s leftover carried into the next.
        </Text>
        <View style={styles.buttons}>
          <Button label="Set it" onPress={() => setEditing(true)} />
        </View>
      </View>
    );
  }

  const owedTotal = owed.reduce((sum, group) => sum + group.owed, 0);
  const soFar = thisMonth.left - thisMonth.start;

  return (
    <View style={styles.card}>
      <Text style={styles.label}>Your money</Text>
      <Text style={[styles.big, money.now < 0 && styles.bad]}>{show(money.now)}</Text>

      <View style={styles.lines}>
        <Line title="Left from earlier months" amount={show(thisMonth.start)} />
        <Line title={`${monthLabel(thisMonth.month).split(" ")[0]} so far`} amount={signed(soFar, show)} tone={soFar < 0 ? "bad" : "good"} />
        {owedTotal > 0 && (
          <Line title={`Plus owed to you (${owed.map((group) => group.personName).join(", ")})`} amount={show(owedTotal)} />
        )}
      </View>

      {message && (
        <Animated.View entering={FadeIn.duration(200)} style={styles.message}>
          <Ionicons name="checkmark-circle" size={18} color={colours.good} />
          <Text style={styles.messageText}>{message}</Text>
        </Animated.View>
      )}

      <View style={styles.footer}>
        <Pressable style={styles.link} onPress={onOpen} accessibilityRole="link">
          <Text style={styles.linkText}>Month by month</Text>
          <Ionicons name="chevron-forward" size={16} color={colours.accent} />
        </Pressable>
        <Pressable
          style={styles.link}
          onPress={() => {
            setMessage(null);
            setEditing(true);
          }}
          accessibilityRole="button"
        >
          <Ionicons name="create-outline" size={16} color={colours.accent} />
          <Text style={styles.linkText}>Correct it</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** +₹1,200.00 or −₹300.00 */
export function signed(amount, show) {
  return amount < 0 ? `−${show(-amount)}` : `+${show(amount)}`;
}

/** What to say after saving what you have. */
export function checkMessage(first, difference, month, show) {
  if (first) return "Saved. From now on each month’s leftover carries into the next.";
  if (difference === 0) return "Saved. It matched exactly.";
  const where = `It shows as Unrecorded in ${monthLabel(month).split(" ")[0]}.`;
  return difference < 0
    ? `Saved. That’s ${show(-difference)} less than the app worked out (spending you didn’t record?). ${where}`
    : `Saved. That’s ${show(difference)} more than the app worked out (money in you didn’t record?). ${where}`;
}

function Line({ title, amount, tone }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.line}>
      <Text style={styles.lineTitle}>{title}</Text>
      <Text style={[styles.lineAmount, tone && { color: colours[tone] }]}>{amount}</Text>
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  card: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    padding: space.lg,
    gap: space.md,
  },
  label: { fontSize: 15, fontWeight: "600", color: colours.muted },
  big: { fontSize: 34, fontWeight: "800", color: colours.ink, fontVariant: ["tabular-nums"] },
  bad: { color: colours.bad },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  lines: { gap: space.xs },
  line: { flexDirection: "row", alignItems: "baseline", gap: space.sm },
  lineTitle: { flex: 1, minWidth: 0, fontSize: 14, color: colours.muted },
  lineAmount: { fontSize: 15, fontWeight: "600", color: colours.ink, fontVariant: ["tabular-nums"] },
  message: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  messageText: { flex: 1, fontSize: 13, lineHeight: 18, color: colours.ink },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.md },
  link: { flexDirection: "row", alignItems: "center", gap: space.xs, paddingVertical: space.xs },
  linkText: { fontSize: 15, fontWeight: "600", color: colours.accent },
});
