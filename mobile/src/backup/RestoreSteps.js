import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import Button from "../components/Button";
import { dateTimeLabel } from "../dates";
import { radius, space, useColours, useStyles } from "../theme";
import { openBackup, restoreBackup } from "./backup";
import { countItems, readBackupData } from "./backupData";
import { pickTextFile } from "../files/pickTextFile";
import { BackupError, readHeader } from "./lock";
import PasswordInput from "./PasswordInput";

// The rows of the "what will change" table: [what, key in countItems].
const COUNTED = [
  ["Payments", "payments"],
  ["Repeating payments", "recurring"],
  ["Categories", "categories"],
  ["Payment methods", "methods"],
  ["Tags", "tags"],
];

/**
 * Restoring, one step at a time in a box over the screen:
 *   1. "pick":     choose the backup file;
 *   2. "password": type its password (the file's date is shown first);
 *   3. "confirm":  see what's in the backup next to what's on the phone, then replace.
 * Nothing on the phone changes before "Replace everything" in step 3.
 * onRestored(message) is called when done; onClose() closes the box without restoring.
 */
export default function RestoreSteps({ visible, onClose, onRestored }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const [step, setStep] = useState("pick");
  const [file, setFile] = useState(null); // { name, text, createdAt }
  const [password, setPassword] = useState("");
  const [data, setData] = useState(null); // the unlocked backup
  const [counts, setCounts] = useState(null); // { backup, phone }
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(""); // what's happening, like "Unlocking…", or ""

  // Start from the first step each time the box opens.
  useEffect(() => {
    if (!visible) return;
    setStep("pick");
    setFile(null);
    setPassword("");
    setData(null);
    setError("");
    setBusy("");
  }, [visible]);

  if (!visible) return null;

  // Turns a problem into a message to show. BackupErrors are written for people already.
  function show(problem, fallback) {
    if (problem instanceof BackupError) setError(problem.message);
    else {
      console.error(fallback, problem);
      setError(fallback);
    }
  }

  async function chooseFile() {
    setError("");
    try {
      const picked = await pickTextFile();
      if (!picked) return; // closed the picker
      if (picked.tooBig) {
        setError(`“${picked.name}” is too big to be a backup file.`);
        return;
      }
      const header = readHeader(picked.text); // throws if it isn't a backup
      setFile({ name: picked.name, text: picked.text, createdAt: header.createdAt });
      setPassword("");
      setStep("password");
    } catch (problem) {
      show(problem, "That file couldn't be read.");
    }
  }

  async function unlock() {
    if (password === "") {
      setError("Type the backup’s password.");
      return;
    }
    setError("");
    setBusy("Unlocking…");
    try {
      const unlocked = await openBackup(file.text, password);
      setData(unlocked);
      setCounts({ backup: countItems(unlocked), phone: countItems(await readBackupData(db)) });
      setStep("confirm");
    } catch (problem) {
      show(problem, "The backup couldn't be opened.");
    } finally {
      setBusy("");
    }
  }

  async function replace() {
    setError("");
    setBusy("Restoring…");
    try {
      await restoreBackup(db, data, file.createdAt);
      const payments = counts.backup.payments;
      onRestored(
        `Restored ${payments} ${payments === 1 ? "payment" : "payments"} from the backup of ${dateTimeLabel(new Date(file.createdAt))}.`
      );
    } catch (problem) {
      // restoreBackupData runs in one transaction, so the phone still has all it had.
      show(problem, "The backup couldn't be restored. Nothing on this phone was changed.");
    } finally {
      setBusy("");
    }
  }

  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <ScrollView style={styles.boxScroll} contentContainerStyle={styles.box}>
          <Text style={styles.title}>Restore from a backup</Text>

          <Animated.View key={step} entering={FadeIn.duration(200)} style={styles.step}>
            {step === "pick" && (
              <>
                <Text style={styles.body}>Pick a backup file you made earlier (it ends in “.fmbackup”).</Text>
                <View style={styles.row}>
                  <Button label="Choose file" onPress={chooseFile} />
                  <Button label="Cancel" outline onPress={onClose} />
                </View>
              </>
            )}

            {step === "password" && (
              <>
                <Text style={styles.body}>
                  Backup made on <Text style={styles.strong}>{dateTimeLabel(new Date(file.createdAt))}</Text>
                </Text>
                <Text style={styles.fileName}>{file.name}</Text>
                <PasswordInput
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    setError("");
                  }}
                  label="The backup’s password"
                  autoFocus
                  onSubmitEditing={unlock}
                />
                {!busy && (
                  <View style={styles.row}>
                    <Button label="Unlock" onPress={unlock} />
                    <Button label="Choose another file" outline onPress={() => setStep("pick")} />
                  </View>
                )}
              </>
            )}

            {step === "confirm" && (
              <>
                <View style={styles.table} accessibilityRole="summary">
                  <View style={styles.tableRow}>
                    <Text style={[styles.cell, styles.what]} />
                    <Text style={[styles.cell, styles.head]}>In the backup</Text>
                    <Text style={[styles.cell, styles.head]}>On this phone now</Text>
                  </View>
                  {COUNTED.map(([label, key]) => (
                    <View key={key} style={styles.tableRow}>
                      <Text style={[styles.cell, styles.what]}>{label}</Text>
                      <Text style={[styles.cell, styles.number]}>{counts.backup[key]}</Text>
                      <Text style={[styles.cell, styles.number]}>{counts.phone[key]}</Text>
                    </View>
                  ))}
                </View>
                <Text style={styles.warning}>
                  Restoring replaces everything on this phone with the backup. What’s on the phone now will
                  be gone, and this can’t be undone.
                </Text>
                {!busy && (
                  <View style={styles.row}>
                    <Button label="Replace everything" colour={colours.bad} onPress={replace} />
                    <Button label="Cancel" outline onPress={onClose} />
                  </View>
                )}
              </>
            )}
          </Animated.View>

          {busy !== "" && (
            <View style={styles.busy}>
              <ActivityIndicator color={colours.accent} />
              <Text style={styles.body}>{busy}</Text>
            </View>
          )}
          {error !== "" && <Text style={styles.error}>{error}</Text>}
        </ScrollView>
      </View>
    </Modal>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colours.backdrop,
    justifyContent: "center",
    padding: space.lg,
  },
  boxScroll: { flexGrow: 0, borderRadius: radius * 1.5, backgroundColor: colours.surface },
  box: { padding: space.lg, gap: space.md },
  step: { gap: space.md },
  title: { fontSize: 18, fontWeight: "700", color: colours.ink },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  strong: { fontWeight: "700", color: colours.ink },
  fileName: { fontSize: 13, color: colours.muted },
  table: { borderWidth: 1, borderColor: colours.line, borderRadius: radius },
  tableRow: { flexDirection: "row", borderTopWidth: 1, borderTopColor: colours.line, marginTop: -1 },
  cell: { paddingVertical: space.sm, paddingHorizontal: space.sm, fontSize: 14, color: colours.ink },
  what: { flex: 1.4 },
  head: { flex: 1, fontSize: 12, fontWeight: "600", color: colours.muted, textAlign: "right" },
  number: { flex: 1, textAlign: "right", fontVariant: ["tabular-nums"] },
  warning: { fontSize: 14, lineHeight: 20, color: colours.bad, fontWeight: "600" },
  error: { fontSize: 14, color: colours.bad, fontWeight: "600" },
  busy: { flexDirection: "row", alignItems: "center", gap: space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
