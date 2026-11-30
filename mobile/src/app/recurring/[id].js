import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Button from "../../components/Button";
import Toast from "../../components/Toast";
import { dayLabel, monthLabel, monthOf, todayKey } from "../../dates";
import { formatMoney } from "../../money";
import PaymentForm from "../../payments/PaymentForm";
import {
  cancelRecurring,
  deleteRecurring,
  getRecurring,
  pauseRecurring,
  paymentsAddedBy,
  resumeRecurring,
  updateRecurring,
} from "../../recurring/recurringDb";
import { rebookQuietly } from "../../notifications/rebook";
import { scheduleText } from "../../recurring/RecurringRow";
import { radius, space, useColours, useStyles } from "../../theme";

const UNITS = { weekly: "week", monthly: "month", yearly: "year" };

function paymentsText(count) {
  return `${count} ${count === 1 ? "payment" : "payments"}`;
}

// One recurring payment ("/recurring/3"): change it, pause or resume it, cancel it for good,
// or delete it, and see the payments it has added so far.
export default function RecurringScreen() {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const { id } = useLocalSearchParams();
  const db = useSQLiteContext();
  const router = useRouter();
  const today = todayKey();
  const [item, setItem] = useState(undefined); // undefined while loading, null if it doesn't exist
  const [added, setAdded] = useState([]);
  const [confirming, setConfirming] = useState(null); // "cancel", "delete" or null
  const [problem, setProblem] = useState(null);

  const load = useCallback(async () => {
    setItem(await getRecurring(db, Number(id)));
    setAdded(await paymentsAddedBy(db, Number(id)));
  }, [db, id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Hide a problem message after 4 seconds.
  useEffect(() => {
    if (!problem) return;
    const timer = setTimeout(() => setProblem(null), 4000);
    return () => clearTimeout(timer);
  }, [problem]);

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/subscriptions");
  }

  // Runs one of the database actions; shows its error, or reloads (or leaves) when done.
  async function run(action, { leave = false } = {}) {
    try {
      const result = await action();
      if (result?.error) return setProblem({ id: Date.now(), message: result.error });
      rebookQuietly(db); // its notifications change with it
      setConfirming(null);
      if (leave) goBack();
      else await load();
    } catch (error) {
      console.error(error);
      setProblem({ id: Date.now(), message: "That didn’t work. Please try again." });
    }
  }

  function save(payment, _frequency, endDate) {
    return run(
      () =>
        updateRecurring(
          db,
          item.id,
          {
            name: payment.name,
            amount_minor: payment.amount_minor,
            category_id: payment.category_id,
            payment_method_id: payment.payment_method_id,
            note: payment.note,
            end_date: endDate,
          },
          todayKey()
        ),
      { leave: true }
    );
  }

  if (item === undefined) return <View style={styles.screen} />;

  if (item === null) {
    return (
      <View style={[styles.screen, styles.padded]}>
        <View style={styles.card}>
          <Text style={styles.title}>This repeating payment doesn’t exist any more</Text>
          <Text style={styles.body}>It may have been deleted.</Text>
          <View style={styles.row}>
            <Button label="Back to subscriptions" onPress={goBack} />
          </View>
        </View>
      </View>
    );
  }

  const total = added.reduce((sum, payment) => sum + payment.amount_minor, 0);
  const summary = (
    <View style={styles.card}>
      <Text style={styles.title}>{item.name}</Text>
      <Text style={styles.price}>
        {formatMoney(item.amount_minor, item.currency)}
        <Text style={styles.unit}> /{UNITS[item.frequency]}</Text>
      </Text>
      <Text style={styles.body}>{scheduleText(item, today)}</Text>
      {item.end_date && (
        <Text style={styles.body}>Last payment in {monthLabel(monthOf(item.end_date))}</Text>
      )}
      <Text style={styles.body}>
        Started {dayLabel(item.start_date, today)} · {paymentsText(added.length)} so far
        {added.length > 0 ? `, ${formatMoney(total, item.currency)} in all` : ""}
      </Text>
    </View>
  );

  const actions = (
    <View style={styles.card}>
      {confirming === "cancel" && (
        <>
          <Text style={styles.body}>
            Cancel “{item.name}”? No more payments will be added, and it can’t be restarted. Its{" "}
            {paymentsText(added.length)} so far stay in your history.
          </Text>
          <View style={styles.row}>
            <Button label="Cancel it" colour={colours.bad} onPress={() => run(() => cancelRecurring(db, item.id, todayKey()))} />
            <Button label="Keep it" outline onPress={() => setConfirming(null)} />
          </View>
        </>
      )}
      {confirming === "delete" && (
        <>
          <Text style={styles.body}>
            Delete “{item.name}” completely? Its {paymentsText(added.length)} stay in your history, as normal payments.
          </Text>
          <View style={styles.row}>
            <Button label="Delete" colour={colours.bad} onPress={() => run(() => deleteRecurring(db, item.id), { leave: true })} />
            <Button label="Keep it" outline onPress={() => setConfirming(null)} />
          </View>
        </>
      )}
      {confirming === null && (
        <View style={styles.row}>
          {item.status === "active" && (
            <Button label="Pause" outline onPress={() => run(() => pauseRecurring(db, item.id, todayKey()))} />
          )}
          {item.status === "paused" && (
            <Button label="Resume" onPress={() => run(() => resumeRecurring(db, item.id, todayKey()))} />
          )}
          {item.status !== "cancelled" && (
            <Button label="Cancel for good" outline onPress={() => setConfirming("cancel")} />
          )}
          <Button label="Delete" outline onPress={() => setConfirming("delete")} />
        </View>
      )}
      {item.status === "paused" && confirming === null && (
        <Text style={styles.hint}>While paused, nothing is added. When you resume, the missed ones are skipped.</Text>
      )}
    </View>
  );

  const history = added.length > 0 && (
    <View style={styles.group}>
      <Text style={styles.groupTitle}>Payments so far</Text>
      <View style={styles.groupCard}>
        {added.map((payment, index) => (
          <Pressable
            key={payment.id}
            style={({ pressed }) => [styles.payment, index > 0 && styles.divider, pressed && styles.pressed]}
            onPress={() => router.push(`/payment/${payment.id}`)}
            accessibilityRole="button"
          >
            <Text style={styles.paymentDate}>{dayLabel(payment.payment_date, today)}</Text>
            <Text style={styles.paymentAmount}>{formatMoney(payment.amount_minor, payment.currency)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      {item.status === "cancelled" ? (
        // A cancelled one is final: no form, just what it was and what it added.
        <ScrollView contentContainerStyle={styles.content}>
          {summary}
          {actions}
          {history}
        </ScrollView>
      ) : (
        <PaymentForm key={item.id} recurring={item} onSave={save} saveLabel="Save changes" header={summary}>
          {actions}
          {history}
        </PaymentForm>
      )}
      {problem && <Toast key={problem.id} message={problem.message} tone="bad" />}
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  padded: { padding: space.lg },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xl * 2 },
  card: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    padding: space.lg,
    gap: space.sm,
  },
  title: { fontSize: 20, fontWeight: "700", color: colours.ink },
  price: { fontSize: 24, fontWeight: "700", color: colours.ink, fontVariant: ["tabular-nums"] },
  unit: { fontSize: 15, fontWeight: "400", color: colours.muted },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  hint: { fontSize: 13, color: colours.muted },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  group: { gap: space.xs },
  groupTitle: { fontSize: 13, fontWeight: "700", color: colours.muted, paddingHorizontal: space.xs },
  groupCard: {
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    overflow: "hidden",
    backgroundColor: colours.surface,
  },
  payment: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  divider: { borderTopWidth: 1, borderTopColor: colours.line },
  pressed: { backgroundColor: colours.ground },
  paymentDate: { fontSize: 15, color: colours.ink },
  paymentAmount: { fontSize: 15, fontWeight: "600", color: colours.ink, fontVariant: ["tabular-nums"] },
});
