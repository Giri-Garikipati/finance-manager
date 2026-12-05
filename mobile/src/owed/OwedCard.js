import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import Button from "../components/Button";
import { shortDateLabel } from "../dates";
import { currencySymbol, formatMoney, toAmountText } from "../money";
import { radius, space, useColours, useStyles } from "../theme";
import { checkPayback } from "./owed";

/**
 * Home's "Owed to you": who owes you what, payment by payment, with a "paid me back" button
 * for each person. The button asks how much (all of it, already filled in), then records it.
 *
 * groups:     from listOwed, in this card's currency
 * onReceived: called with (group, amount in paise); saves the payback
 */
export default function OwedCard({ groups, today, onReceived }) {
  const styles = useStyles(makeStyles);
  return (
    <Animated.View style={styles.card} entering={FadeIn} exiting={FadeOut} layout={LinearTransition}>
      <Text style={styles.title}>Owed to you</Text>
      {groups.map((group) => (
        <Person key={`${group.personId}/${group.currency}`} group={group} today={today} onReceived={onReceived} />
      ))}
      <Text style={styles.hint}>Not counted as your spending, so it doesn’t lower Safe to spend.</Text>
    </Animated.View>
  );
}

/** One person: what they owe in all, each payment, and the payback button. */
function Person({ group, today, onReceived }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [asking, setAsking] = useState(false);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const money = (value) => formatMoney(value, group.currency);

  function open() {
    setAmount(toAmountText(group.owed)); // all of it; change it for a part payback
    setError("");
    setAsking(true);
  }

  async function save() {
    const checked = checkPayback(amount, group);
    if (checked.error) return setError(checked.error);
    setSaving(true);
    try {
      await onReceived(group, checked.amount);
      setAsking(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.person}>
      <View style={styles.row}>
        <Ionicons name="person-circle-outline" size={22} color={colours.accent} />
        <Text style={styles.name}>{group.personName} owes you</Text>
        <Text style={styles.total}>{money(group.owed)}</Text>
      </View>
      {group.payments.map((payment) => (
        <View key={payment.id} style={styles.item}>
          <Text style={styles.itemName} numberOfLines={1}>
            {payment.name} · {shortDateLabel(payment.date, today)}
            {payment.left < payment.amount ? ` (part of ${money(payment.amount)})` : ""}
          </Text>
          <Text style={styles.itemAmount}>{money(payment.left)}</Text>
        </View>
      ))}

      {asking ? (
        <Animated.View entering={FadeIn.duration(200)} style={styles.ask}>
          <Text style={styles.label}>How much did {group.personName} pay back?</Text>
          <View style={styles.amountBox}>
            <Text style={styles.symbol}>{currencySymbol(group.currency)}</Text>
            <TextInput
              style={styles.amountInput}
              value={amount}
              onChangeText={(text) => {
                setAmount(text);
                setError("");
              }}
              keyboardType="decimal-pad"
              maxLength={16}
              selectTextOnFocus
              onSubmitEditing={save}
              accessibilityLabel="Amount paid back"
            />
          </View>
          {error !== "" && <Text style={styles.error}>{error}</Text>}
          <Text style={styles.hint}>It’s added to your payments, dated now. Less than all of it is fine too.</Text>
          <View style={styles.buttons}>
            <Button label={saving ? "Saving…" : "Received"} colour="good" onPress={save} disabled={saving} />
            <Button label="Cancel" outline onPress={() => setAsking(false)} />
          </View>
        </Animated.View>
      ) : (
        <View style={styles.buttons}>
          <Button label={`${group.personName} paid me back`} onPress={open} />
        </View>
      )}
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
  title: { fontSize: 17, fontWeight: "700", color: colours.ink },
  person: { gap: space.sm, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colours.line },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  name: { flex: 1, fontSize: 16, fontWeight: "600", color: colours.ink },
  total: { fontSize: 17, fontWeight: "700", color: colours.ink, fontVariant: ["tabular-nums"] },
  item: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingLeft: 30 },
  itemName: { flex: 1, minWidth: 0, fontSize: 14, color: colours.muted },
  itemAmount: { fontSize: 14, color: colours.muted, fontVariant: ["tabular-nums"] },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  ask: { gap: space.sm },
  label: { fontSize: 13, fontWeight: "600", color: colours.muted },
  amountBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: radius,
    paddingLeft: space.md,
  },
  symbol: { fontSize: 22, fontWeight: "700", color: colours.muted },
  amountInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 22,
    fontWeight: "700",
    color: colours.ink,
    paddingHorizontal: space.sm,
    paddingVertical: space.sm,
    fontVariant: ["tabular-nums"],
  },
  error: { fontSize: 13, color: colours.bad },
  hint: { fontSize: 13, lineHeight: 18, color: colours.muted },
});
