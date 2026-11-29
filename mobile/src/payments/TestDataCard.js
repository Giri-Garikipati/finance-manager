import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { todayKey } from "../dates";
import { colours, radius, space } from "../theme";
import { countPayments, deleteAllPayments } from "./paymentsDb";
import { loadSamplePayments } from "./samplePayments";

/**
 * Buttons for trying the app in the preview: load fake payments, or delete everything.
 * The Settings screen shows this card only in the preview (__DEV__), never on your phone.
 */
export default function TestDataCard() {
  const db = useSQLiteContext();
  const [count, setCount] = useState(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setCount(await countPayments(db));
  }, [db]);

  // Count again every time Settings comes into view, for example after adding a payment.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  async function loadSamples() {
    const added = await loadSamplePayments(db, todayKey());
    setMessage(`Added ${added} sample payments.`);
    await refresh();
  }

  async function deleteAll() {
    await deleteAllPayments(db);
    setConfirmingDelete(false);
    setMessage("All payments deleted.");
    await refresh();
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Test data (preview only)</Text>
      <Text style={styles.body}>
        {count === null ? "Counting…" : `${count} ${count === 1 ? "payment" : "payments"} saved in this preview.`}
      </Text>

      {confirmingDelete ? (
        <View style={styles.confirm}>
          <Text style={styles.body}>Delete all {count} payments? This can’t be undone.</Text>
          <View style={styles.row}>
            <Button label="Delete all" onPress={deleteAll} colour={colours.bad} />
            <Button label="Keep them" onPress={() => setConfirmingDelete(false)} outline />
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          <Button label="Load sample payments" onPress={loadSamples} colour={colours.accent} />
          <Button label="Delete all" onPress={() => setConfirmingDelete(true)} outline disabled={!count} />
        </View>
      )}

      {message !== "" && <Text style={styles.message}>{message}</Text>}
    </View>
  );
}

function Button({ label, onPress, colour, outline = false, disabled = false }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        outline ? styles.outline : { backgroundColor: colour },
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.8 },
      ]}
    >
      <Text style={[styles.buttonText, outline && { color: colours.ink }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
  button: { borderRadius: radius, paddingVertical: space.md, paddingHorizontal: space.lg },
  outline: { borderWidth: 1, borderColor: colours.line, backgroundColor: colours.surface },
  buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
  message: { fontSize: 14, color: colours.good, fontWeight: "600" },
});
