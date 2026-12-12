import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Toast from "../components/Toast";
import { todayKey } from "../dates";
import { DEFAULT_CURRENCY, formatMoney } from "../money";
import { rebookQuietly } from "../notifications/rebook";
import OwedCard from "../owed/OwedCard";
import { listOwed, recordPayback } from "../owed/owedDb";
import { radius, space, useStyles } from "../theme";

// "Owed to you" (opened from Home): who owes you what, payment by payment, with a
// "paid me back" button for each person.
export default function OwedScreen() {
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const { currency = DEFAULT_CURRENCY } = useLocalSearchParams();
  const [groups, setGroups] = useState(null);
  const [toast, setToast] = useState(null);

  const load = useCallback(async () => {
    const owed = await listOwed(db);
    setGroups(owed.filter((group) => group.currency === currency));
  }, [db, currency]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Hide the message 4 seconds after it appears.
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  // "Mom paid me back": add the payback, then book fewer reminders.
  async function received(group, amount) {
    const saved = await recordPayback(db, { personId: group.personId, currency: group.currency, amount });
    if (saved) {
      setToast({ id: Date.now(), message: `Recorded: ${saved.name} ${formatMoney(saved.amount_minor, saved.currency)}` });
    }
    rebookQuietly(db);
    await load();
  }

  if (!groups) return <View style={styles.screen} />;

  return (
    <View style={styles.screen}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        {groups.length > 0 ? (
          <OwedCard groups={groups} today={todayKey()} onReceived={received} />
        ) : (
          <View style={styles.card}>
            <Text style={styles.body}>Nobody owes you anything right now.</Text>
          </View>
        )}
      </ScrollView>
      {toast && <Toast key={toast.id} message={toast.message} tone="good" />}
    </View>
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
  },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
});
