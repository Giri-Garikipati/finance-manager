import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { resetReminderForTesting } from "../backup/reminder";
import Button from "../components/Button";
import { todayKey } from "../dates";
import { deleteAllPeople } from "../people/peopleDb";
import { countRecurring, deleteAllRecurring } from "../recurring/recurringDb";
import { radius, space, useColours, useStyles } from "../theme";
import { deleteAllChecks } from "../yourMoney/yourMoneyDb";
import { countPayments, deleteAllPayments } from "./paymentsDb";
import { loadSamplePayments } from "./samplePayments";

function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * Buttons for trying the app in the preview: load fake payments, or delete everything.
 * The Settings screen shows this card only in the preview (__DEV__), never on your phone.
 */
export default function TestDataCard() {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const [count, setCount] = useState(null);
  const [recurringCount, setRecurringCount] = useState(0);
  const [version, setVersion] = useState(null); // the database's version (its last change's number)
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setCount(await countPayments(db));
    setRecurringCount(await countRecurring(db));
    setVersion((await db.getFirstAsync("PRAGMA user_version")).user_version);
  }, [db]);

  // Count again every time Settings comes into view, for example after adding a payment.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  async function loadSamples() {
    const { payments, recurring } = await loadSamplePayments(db, todayKey());
    setMessage(`Added ${plural(payments, "payment", "payments")} and ${plural(recurring, "repeating one", "repeating ones")}.`);
    await refresh();
  }

  // Deletes the recurring payments, people and "Your money" amounts too, so loading the
  // samples again doesn't double them.
  async function deleteAll() {
    await deleteAllPayments(db);
    await deleteAllRecurring(db);
    await deleteAllPeople(db);
    await deleteAllChecks(db);
    setConfirmingDelete(false);
    setMessage("All payments and repeating payments deleted.");
    await refresh();
  }

  // The backup banner on Home needs an old backup (or none) to appear; these fake one.
  async function oldBackup() {
    await resetReminderForTesting(db, new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString());
    setMessage("Last backup is now 40 days ago. Open Home to see the reminder.");
  }

  async function noBackup() {
    await resetReminderForTesting(db, null);
    setMessage("No backup made yet. Open Home to see the reminder.");
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Test data (preview only)</Text>
      {version !== null && <Text style={styles.body}>Database ready, version {version}.</Text>}
      <Text style={styles.body}>
        {count === null
          ? "Counting…"
          : `${plural(count, "payment", "payments")} and ${plural(recurringCount, "repeating payment", "repeating payments")} saved in this preview.`}
      </Text>

      {confirmingDelete ? (
        <View style={styles.confirm}>
          <Text style={styles.body}>
            Delete all {plural(count, "payment", "payments")} and {plural(recurringCount, "repeating payment", "repeating payments")}? This can’t be undone.
          </Text>
          <View style={styles.row}>
            <Button label="Delete all" onPress={deleteAll} colour={colours.bad} />
            <Button label="Keep them" onPress={() => setConfirmingDelete(false)} outline />
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          <Button label="Load sample payments" onPress={loadSamples} colour={colours.accent} />
          <Button label="Delete all" onPress={() => setConfirmingDelete(true)} outline disabled={!count && !recurringCount} />
        </View>
      )}

      <Text style={styles.body}>Backup reminder (also undoes “Not now”):</Text>
      <View style={styles.row}>
        <Button label="Last backup 40 days ago" onPress={oldBackup} outline />
        <Button label="No backup yet" onPress={noBackup} outline />
      </View>

      {message !== "" && <Text style={styles.message}>{message}</Text>}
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
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  confirm: { gap: space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  message: { fontSize: 14, color: colours.good, fontWeight: "600" },
});
