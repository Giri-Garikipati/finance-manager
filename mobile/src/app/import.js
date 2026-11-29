import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import CategoryPicker from "../categories/CategoryPicker";
import { categoryLabel } from "../categories/tree";
import Button from "../components/Button";
import { pickTextFile } from "../files/pickTextFile";
import { DEFAULT_CURRENCY } from "../money";
import RememberRule from "../rules/RememberRule";
import { applyRules, guessKeyword } from "../rules/rules";
import { listRules, rememberCategory } from "../rules/rulesDb";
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
 *   "review":  the sorting rules fill in names, categories and methods; tick what to import
 *              and change any category. Nothing is saved before "Import".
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
  const [rules, setRules] = useState([]);
  const [chosen, setChosen] = useState(new Map()); // row key -> category you picked (or null for none)
  const [ticked, setTicked] = useState(new Set());
  const [picking, setPicking] = useState(null); // the row whose category is being picked
  const [remembering, setRemembering] = useState(null); // { row, category, keyword }
  const [added, setAdded] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Each row with what the rules say, and your own category choice on top.
  const review = useMemo(() => {
    if (!sorted) return null;
    const withRules = (row) => {
      const sortedRow = applyRules(row, rules);
      const rule = sortedRow.matched.category;
      const category = chosen.has(row.key)
        ? chosen.get(row.key)
        : rule
          ? { id: rule.category_id, name: rule.category_name, parent_name: rule.category_parent_name }
          : null;
      return { ...sortedRow, category, category_id: category?.id ?? null, methodName: sortedRow.matched.method?.method_name ?? null };
    };
    return { ...sorted, fresh: sorted.fresh.map(withRules), maybe: sorted.maybe.map(withRules) };
  }, [sorted, rules, chosen]);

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
        await startReview(table, remembered);
      } else {
        setColumns(guessColumns(table.header));
        setStep("columns");
      }
    } catch (problem) {
      console.error("Couldn't read the statement", problem);
      setError("That file couldn’t be read. Is it the statement, saved as CSV?");
    }
  }

  // Reads the rows with the columns, sorts them into new / maybe / already imported, and
  // loads the sorting rules.
  async function startReview(table, chosenColumns) {
    const { payments, problems } = readPayments(table.rows, chosenColumns);
    const result = await sortForReview(db, payments, CURRENCY);
    setRules(await listRules(db));
    setChosen(new Map());
    setSorted({ ...result, problems });
    setTicked(new Set(result.fresh.map((payment) => payment.key)));
    setStep("review");
  }

  async function confirmColumns() {
    await rememberColumns(db, file.table.signature, columns);
    await startReview(file.table, columns);
  }

  function toggle(key) {
    const next = new Set(ticked);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setTicked(next);
  }

  // You picked a category for a row: it's kept for that row, then "always?" is offered.
  function pickCategory(category) {
    const row = picking;
    setPicking(null);
    setChosen(new Map(chosen).set(row.key, category));
    if (category) {
      setRemembering({ row, category, keyword: row.matched.category?.keyword ?? guessKeyword(row.description) });
    }
  }

  // "Always": a rule for the word. The other rows with it are sorted straight away, because
  // the rows are worked out again from the new rules.
  async function rememberWord(keyword) {
    const result = await rememberCategory(db, keyword, remembering.category.id);
    if (result.error) return result;
    setRules(await listRules(db));
    setRemembering(null);
    return {};
  }

  async function importTicked() {
    setBusy(true);
    try {
      const chosenRows = [...review.fresh, ...review.maybe].filter((payment) => ticked.has(payment.key));
      setAdded(await saveImported(db, chosenRows, CURRENCY));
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
          sorted={review}
          ticked={ticked}
          currency={CURRENCY}
          busy={busy}
          onToggle={toggle}
          onPickCategory={setPicking}
          onImport={importTicked}
          onChangeColumns={() => setStep("columns")}
        />
        <CategoryPicker
          visible={picking !== null}
          title={picking?.type === "income" ? "Income category" : "Spending category"}
          types={[picking?.type ?? "expense"]}
          selectedId={picking ? review.fresh.concat(review.maybe).find((row) => row.key === picking.key)?.category_id : null}
          extraChoices={[{ key: "none", label: "No category (Uncategorised)", selected: false, onPress: () => pickCategory(null) }]}
          onPick={pickCategory}
          onClose={() => setPicking(null)}
        />
        <RememberRule
          visible={remembering !== null}
          keyword={remembering?.keyword ?? ""}
          target={remembering ? categoryLabel(remembering.category) : ""}
          onAlways={rememberWord}
          onClose={() => setRemembering(null)}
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
              Download your statement from your bank’s app or website as a CSV file, then pick it here. Your sorting
              rules fill in names and categories, you check every payment, and only then is anything saved.
              Payments imported before are skipped.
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
              They’re in Payments, with the categories you checked. Tap any payment to change it.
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
