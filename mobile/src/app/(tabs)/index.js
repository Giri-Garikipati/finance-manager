import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { countPayments } from "../../payments/paymentsDb";
import { colours, radius, space } from "../../theme";

// The Home tab. For now it shows that the database on this device is open and up to date.
// The dashboard (step 5) will live here.
export default function HomeScreen() {
  const db = useSQLiteContext();
  const [status, setStatus] = useState(null);

  // Ask the database for its version and how many payments it holds, every time
  // Home comes into view, so the count is right after adding a payment.
  useFocusEffect(
    useCallback(() => {
      async function load() {
        const { user_version } = await db.getFirstAsync("PRAGMA user_version");
        setStatus({ version: user_version, count: await countPayments(db) });
      }
      load();
    }, [db])
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.title}>Your money, on your phone</Text>
        <Text style={styles.body}>
          Everything you record stays on this device and works without internet. Add payments,
          see where your money goes, and keep a backup file when you change phones.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Database</Text>
        <Text style={styles.value}>{status ? `Ready, version ${status.version}` : "Opening…"}</Text>
        {status && (
          <Text style={styles.body}>
            {status.count === 1 ? "1 payment saved" : `${status.count} payments saved`}
          </Text>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  content: { padding: space.lg, gap: space.md },
  card: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    padding: space.lg,
    gap: space.sm,
  },
  title: { fontSize: 20, fontWeight: "700", color: colours.ink },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  label: { fontSize: 13, fontWeight: "600", color: colours.muted },
  value: { fontSize: 22, fontWeight: "700", color: colours.ink },
});
