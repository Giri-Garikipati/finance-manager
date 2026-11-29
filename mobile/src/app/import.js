import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import Button from "../components/Button";
import { pickTextFile } from "../files/pickTextFile";
import { DEFAULT_CURRENCY } from "../money";
import ColumnStep from "../statements/ColumnStep";
import { getRememberedColumns, rememberColumns, saveImported, sortForReview } from "../statements/importDb";
import { columnsComplete, findTable, guessColumns, notACsv, readPayments } from "../statements/readStatement";
import ReviewStep from "../statements/ReviewStep";
import { space, useColours, useStyles } from "../theme";

// Bank statements are in rupees for now; a currency choice comes with EUR accounts.
const CURRENCY = DEFAULT_CURRENCY;

/**
 * Importing a bank statement, one step at a time:
 *   "pick":    choose the CSV file
 *   "columns": check which column is which (skipped when the app remembers this layout)
 *   "review":  tick what to import; nothing is saved before "Import"
 *   "done":    how many were added
 */
export default function ImportScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [step, setStep] = useState("pick");
  const [file, setFile] = useState(null); // { name, table }
  const [columns, setColumns] = useState(null);
  const [sorted, setSorted] = useState(null); // { fresh, maybe, already, problems }
  const [ticked, setTicked] = useState(new Set());
  const [added, setAdded] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function chooseFile() {
    setError("");
    try {
      const picked = await pickTextFile();
      if (!picked) return; // closed the picker
      if (picked.tooBig) return setError(`“${picked.name}” is too big to be a statement.`);
      const notCsv = notACsv(picked.text);
      if (notCsv) return setError(notCsv);
      const table = findTable(picked.text);
      if (table.error) return setError(table.error);

      setFile({ name: picked.name, table });
      const remembered = await getRememberedColumns(db, table.signature);
      if (remembered && columnsComplete(remembered)) {
        setColumns(remembered);
        await review(table, remembered);
      } else {
        setColumns(guessColumns(table.header));
        setStep("columns");
      }
    } catch (problem) {
      console.error("Couldn't read the statement", problem);
      setError("That file couldn’t be read. Is it the statement, saved as CSV?");
    }
  }

  // Reads the rows with the columns, and sorts them into new / maybe / already imported.
  async function review(table, chosen) {
    const { payments, problems } = readPayments(table.rows, chosen);
    const result = await sortForReview(db, payments, CURRENCY);
    setSorted({ ...result, problems });
    setTicked(new Set(result.fresh.map((payment) => payment.key)));
    setStep("review");
  }

  async function confirmColumns() {
    await rememberColumns(db, file.table.signature, columns);
    await review(file.table, columns);
  }

  function toggle(key) {
    const next = new Set(ticked);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setTicked(next);
  }

  async function importTicked() {
    setBusy(true);
    try {
      const chosen = [...sorted.fresh, ...sorted.maybe].filter((payment) => ticked.has(payment.key));
      setAdded(await saveImported(db, chosen, CURRENCY));
      setStep("done");
    } catch (problem) {
      console.error("Import failed", problem);
      setError("The payments couldn’t be saved. Nothing was added; try again.");
    } finally {
      setBusy(false);
    }
  }

  function startAgain() {
    setStep("pick");
    setFile(null);
    setColumns(null);
    setSorted(null);
    setError("");
  }

  if (step === "review") {
    return (
      <View style={styles.screen}>
        {error !== "" && <Text style={[styles.error, styles.padded]}>{error}</Text>}
        <ReviewStep
          fileName={file.name}
          sorted={sorted}
          ticked={ticked}
          currency={CURRENCY}
          busy={busy}
          onToggle={toggle}
          onImport={importTicked}
          onChangeColumns={() => setStep("columns")}
        />
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Animated.View key={step} entering={FadeIn.duration(200)} style={styles.step}>
        {step === "pick" && (
          <>
            <Ionicons name="document-text-outline" size={40} color={colours.accent} />
            <Text style={styles.title}>Import a bank statement</Text>
            <Text style={styles.body}>
              Download your statement from your bank’s app or website as a CSV file, then pick it here. You’ll
              check every payment before anything is saved, and payments imported before are skipped.
            </Text>
            <Text style={styles.hint}>
              Only the dates, descriptions and amounts are read. Your account details at the top of the file are
              ignored, and nothing leaves this phone.
            </Text>
            {error !== "" && <Text style={styles.error}>{error}</Text>}
            <View style={styles.row}>
              <Button label="Choose CSV file" onPress={chooseFile} />
            </View>
          </>
        )}

        {step === "columns" && (
          <>
            <Text style={styles.title}>Match the columns</Text>
            <Text style={styles.fileName} numberOfLines={1}>{file.name}</Text>
            <ColumnStep
              table={file.table}
              columns={columns}
              currency={CURRENCY}
              onChange={setColumns}
              onContinue={confirmColumns}
            />
            <View style={styles.row}>
              <Button label="Choose another file" outline onPress={startAgain} />
            </View>
          </>
        )}

        {step === "done" && (
          <>
            <Ionicons name="checkmark-circle-outline" size={40} color={colours.good} />
            <Text style={styles.title}>
              Imported {added} {added === 1 ? "payment" : "payments"}
            </Text>
            <Text style={styles.body}>
              They’re in Payments, Uncategorised for now. Sorting them into categories automatically comes in the
              next part (8B); until then you can change any payment’s category by tapping it.
            </Text>
            <View style={styles.row}>
              <Button label="See payments" onPress={() => router.navigate("/payments")} />
              <Button label="Import another file" outline onPress={startAgain} />
            </View>
          </>
        )}
      </Animated.View>
    </ScrollView>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  content: { padding: space.lg, paddingBottom: space.xl * 2 },
  step: { gap: space.md },
  padded: { paddingHorizontal: space.lg, paddingTop: space.md },
  title: { fontSize: 22, fontWeight: "700", color: colours.ink },
  fileName: { fontSize: 13, color: colours.muted },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  hint: { fontSize: 13, lineHeight: 18, color: colours.muted },
  error: { fontSize: 14, fontWeight: "600", color: colours.bad },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
