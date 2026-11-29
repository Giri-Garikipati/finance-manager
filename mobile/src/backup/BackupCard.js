import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import Button from "../components/Button";
import { dateTimeLabel } from "../dates";
import { colours, radius, space } from "../theme";
import { makeBackup } from "./backup";
import { getLastBackup, setLastBackup } from "./backupData";
import { saveBackupFile } from "./backupFile";
import { checkNewPassword } from "./lock";
import PasswordInput from "./PasswordInput";
import RestoreSteps from "./RestoreSteps";

/**
 * The Backup card in Settings: make a password-locked backup file, or restore from one.
 * onRestored() tells the Settings screen that everything was replaced.
 */
export default function BackupCard({ onRestored }) {
  const db = useSQLiteContext();
  const [lastBackup, setLast] = useState(null); // when the last backup was made, or null
  const [choosingPassword, setChoosingPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setLast(await getLastBackup(db));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  function startBackup() {
    setChoosingPassword(true);
    setPassword("");
    setAgain("");
    setShowPassword(false);
    setError("");
    setMessage("");
  }

  async function backUp() {
    const problem = checkNewPassword(password, again);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      const { fileText, fileName, createdAt } = await makeBackup(db, password);
      await saveBackupFile(fileName, fileText);
      // The share sheet doesn't tell the app where (or whether) you saved the file, so
      // "last backup" means when you last made a backup file.
      await setLastBackup(db, createdAt);
      setChoosingPassword(false);
      setPassword("");
      setAgain("");
      setMessage(`Backup file made: ${fileName}`);
      await refresh();
    } catch (problemSaving) {
      console.error("Backup failed", problemSaving);
      setError("The backup file couldn't be made. Nothing was changed; try again.");
    } finally {
      setBusy(false);
    }
  }

  async function restored(text) {
    setRestoring(false);
    setMessage(text);
    await refresh();
    onRestored?.();
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Backup</Text>
      <Text style={styles.body}>
        Your data lives only on this phone. A backup file, locked with a password, lets you keep a copy
        and move everything to a new phone.
      </Text>
      <Text style={styles.last}>
        {lastBackup ? `Last backup: ${dateTimeLabel(new Date(lastBackup))}` : "No backup made yet"}
      </Text>

      {choosingPassword ? (
        <Animated.View entering={FadeIn.duration(200)} style={styles.form}>
          <Text style={styles.label}>Choose a password for this backup</Text>
          <PasswordInput
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              setError("");
            }}
            label="Password (8 characters or more)"
            show={showPassword}
            autoFocus
          />
          <PasswordInput
            value={again}
            onChangeText={(text) => {
              setAgain(text);
              setError("");
            }}
            label="Type it again"
            show={showPassword}
            onSubmitEditing={backUp}
          />
          <Pressable
            onPress={() => setShowPassword(!showPassword)}
            accessibilityRole="checkbox"
            aria-checked={showPassword}
            style={styles.showToggle}
          >
            <Text style={styles.showText}>{showPassword ? "Hide password" : "Show password"}</Text>
          </Pressable>
          <Text style={styles.warning}>
            If you forget this password, nobody can open the backup: not you, not anyone else. The app
            doesn’t keep it anywhere.
          </Text>
          {error !== "" && <Text style={styles.error}>{error}</Text>}

          {busy ? (
            <View style={styles.busy}>
              <ActivityIndicator color={colours.accent} />
              <Text style={styles.body}>Locking your backup…</Text>
            </View>
          ) : (
            <View style={styles.row}>
              <Button label="Make backup file" onPress={backUp} />
              <Button label="Cancel" outline onPress={() => setChoosingPassword(false)} />
            </View>
          )}
        </Animated.View>
      ) : (
        <View style={styles.row}>
          <Button label="Back up now" onPress={startBackup} />
          <Button
            label="Restore from a backup"
            outline
            onPress={() => {
              setMessage("");
              setRestoring(true);
            }}
          />
        </View>
      )}

      {message !== "" && <Text style={styles.message}>{message}</Text>}

      <RestoreSteps visible={restoring} onClose={() => setRestoring(false)} onRestored={restored} />
    </View>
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
  last: { fontSize: 15, fontWeight: "600", color: colours.ink },
  form: { gap: space.sm },
  label: { fontSize: 13, fontWeight: "600", color: colours.muted },
  showToggle: { alignSelf: "flex-start", paddingVertical: space.xs },
  showText: { fontSize: 14, fontWeight: "600", color: colours.accent },
  warning: { fontSize: 14, lineHeight: 20, color: colours.bad },
  error: { fontSize: 14, color: colours.bad, fontWeight: "600" },
  busy: { flexDirection: "row", alignItems: "center", gap: space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  message: { fontSize: 14, color: colours.good, fontWeight: "600" },
});
