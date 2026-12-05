import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import Button from "../components/Button";
import { dayLabel, monthLabel, timeLabel, todayKey } from "../dates";
import { DEFAULT_CURRENCY, formatMoney } from "../money";
import { listOwed } from "../owed/owedDb";
import { radius, space, useColours, useStyles } from "../theme";
import BalanceEditor from "../yourMoney/BalanceEditor";
import { checkMessage, signed } from "../yourMoney/YourMoneyCard";
import { addCheck, deleteCheck, listChecks, yourMoney } from "../yourMoney/yourMoneyDb";

// "Your money", month by month (opened from Home): each month starts with what the month
// before left, then what came in and went out. Below, the amounts you told the app you had,
// which you can delete if one was typed by mistake.
export default function YourMoneyScreen() {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const { currency = DEFAULT_CURRENCY } = useLocalSearchParams();
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState(null);
  const [deleting, setDeleting] = useState(null); // the check whose delete is being confirmed
  const show = (amount) => formatMoney(amount, currency);
  const today = todayKey();

  const load = useCallback(async () => {
    const [money, checks, owed] = await Promise.all([yourMoney(db, currency), listChecks(db, currency), listOwed(db)]);
    setData({ money, checks, owed: owed.filter((group) => group.currency === currency) });
  }, [db, currency]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function save(amount) {
    const first = !data.money.checked;
    const { difference } = await addCheck(db, currency, amount);
    setEditing(false);
    await load();
    setMessage(checkMessage(first, difference, today.slice(0, 7), show));
  }

  async function remove(check) {
    await deleteCheck(db, check.id);
    setDeleting(null);
    setMessage(null);
    await load();
  }

  if (!data) return <View style={styles.screen} />;
  const { money, checks, owed } = data;
  const owedTotal = owed.reduce((sum, group) => sum + group.owed, 0);
  const differences = new Map(money.checks.map((check) => [check.id, check.difference]));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.label}>All your money now</Text>
        <Text style={[styles.big, money.now < 0 && { color: colours.bad }]}>{show(money.now)}</Text>
        {owedTotal > 0 && <Text style={styles.body}>Plus {show(owedTotal)} owed to you.</Text>}
        {!money.checked && (
          <Text style={styles.body}>
            Counted from {show(0)}, because you haven’t told the app what you have yet. Set it below to make it exact.
          </Text>
        )}
        {message && (
          <Animated.View entering={FadeIn.duration(200)} style={styles.message}>
            <Ionicons name="checkmark-circle" size={18} color={colours.good} />
            <Text style={styles.messageText}>{message}</Text>
          </Animated.View>
        )}
        {editing ? (
          <BalanceEditor currency={currency} first={!money.checked} onSave={save} onCancel={() => setEditing(false)} />
        ) : (
          <View style={styles.row}>
            <Button
              label={money.checked ? "Correct it" : "Set what I have"}
              outline={money.checked}
              onPress={() => {
                setMessage(null);
                setEditing(true);
              }}
            />
          </View>
        )}
      </View>

      <Text style={styles.heading}>Month by month</Text>
      <View style={styles.list}>
        {[...money.months].reverse().map((month, index) => (
          <View key={month.month} style={[styles.month, index > 0 && styles.divider]}>
            <View style={styles.monthTop}>
              <Text style={styles.monthName}>
                {monthLabel(month.month)}
                {index === 0 ? " · so far" : ""}
              </Text>
              <Text style={[styles.monthLeft, month.left < 0 && { color: colours.bad }]}>{show(month.left)}</Text>
            </View>
            {/* The sum, so it can be checked at a glance: start + in − out = left. */}
            <Text style={styles.sum}>
              {show(month.start)} at the start <Text style={styles.in}>+ {show(month.in)} in</Text>{" "}
              <Text style={styles.out}>− {show(month.out)} out</Text>
            </Text>
            {month.unrecorded !== 0 && (
              <Text style={styles.unrecorded}>Unrecorded {signed(month.unrecorded, show)} (from a correction)</Text>
            )}
          </View>
        ))}
      </View>
      <Text style={styles.hint}>
        “In” and “out” include money you paid for others and got back, so they can differ from Spent and Received on
        Home.
      </Text>

      {checks.length > 0 && (
        <>
          <Text style={styles.heading}>What you told the app</Text>
          <Animated.View layout={LinearTransition} style={styles.list}>
            {[...checks].reverse().map((check, index) => (
              <Animated.View key={check.id} exiting={FadeOut} layout={LinearTransition} style={[styles.check, index > 0 && styles.divider]}>
                <View style={styles.checkTop}>
                  <View style={styles.checkText}>
                    <Text style={styles.checkAmount}>{show(check.amount_minor)}</Text>
                    <Text style={styles.hint}>
                      {dayLabel(check.check_date, today)}, {timeLabel(check.check_time)}
                      {differences.get(check.id) ? ` · ${signed(differences.get(check.id), show)} unrecorded` : ""}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setDeleting(deleting?.id === check.id ? null : check)}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${show(check.amount_minor)}`}
                    style={styles.trash}
                  >
                    <Ionicons name="trash-outline" size={18} color={colours.muted} />
                  </Pressable>
                </View>
                {deleting?.id === check.id && (
                  <Animated.View entering={FadeIn.duration(200)} style={styles.confirm}>
                    <Text style={styles.body}>Delete this amount? The totals are worked out again without it.</Text>
                    <View style={styles.row}>
                      <Button label="Delete" colour="bad" onPress={() => remove(check)} />
                      <Button label="Keep it" outline onPress={() => setDeleting(null)} />
                    </View>
                  </Animated.View>
                )}
              </Animated.View>
            ))}
          </Animated.View>
        </>
      )}
    </ScrollView>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xl * 2 },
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
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  hint: { fontSize: 13, lineHeight: 18, color: colours.muted },
  heading: { fontSize: 13, fontWeight: "700", color: colours.muted, textTransform: "uppercase", letterSpacing: 0.5, marginTop: space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  message: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  messageText: { flex: 1, fontSize: 13, lineHeight: 18, color: colours.ink },
  list: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    overflow: "hidden",
  },
  divider: { borderTopWidth: 1, borderTopColor: colours.line },
  month: { paddingVertical: space.md, paddingHorizontal: space.lg, gap: 4 },
  monthTop: { flexDirection: "row", alignItems: "baseline", gap: space.sm },
  monthName: { flex: 1, fontSize: 16, fontWeight: "600", color: colours.ink },
  monthLeft: { fontSize: 17, fontWeight: "700", color: colours.ink, fontVariant: ["tabular-nums"] },
  sum: { fontSize: 13, lineHeight: 18, color: colours.muted, fontVariant: ["tabular-nums"] },
  in: { color: colours.good },
  out: { color: colours.ink },
  unrecorded: { fontSize: 13, fontWeight: "600", color: colours.ink },
  check: { paddingVertical: space.md, paddingHorizontal: space.lg, gap: space.sm },
  checkTop: { flexDirection: "row", alignItems: "center", gap: space.sm },
  checkText: { flex: 1, minWidth: 0, gap: 2 },
  checkAmount: { fontSize: 16, fontWeight: "600", color: colours.ink, fontVariant: ["tabular-nums"] },
  trash: { padding: space.sm },
  confirm: { gap: space.sm },
});
