import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Segmented from "../components/Segmented";
import TimeField from "../components/TimeField";
import { dayLabel, nowTime, timeLabel, todayKey } from "../dates";
import { listRecurring } from "../recurring/recurringDb";
import { radius, space, useColours, useStyles } from "../theme";
import { getNotifySettings, setNotifySettings } from "./notifyDb";
import { rebookNotifications } from "./rebook";
import { plannedNotifications } from "./schedule";
import { askPermission } from "./scheduler";

const SHOWN = 4; // how many upcoming notifications the card lists

/**
 * Settings → Notifications: a notification on the day each repeating payment is due
 * (salary, pocket money, Netflix...), at a time you choose, with or without amounts.
 */
export default function NotificationsCard() {
  const db = useSQLiteContext();
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [settings, setSettings] = useState(null);
  const [upcoming, setUpcoming] = useState([]);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const saved = await getNotifySettings(db);
    setSettings(saved);
    const now = new Date();
    setUpcoming(
      plannedNotifications(await listRecurring(db), {
        today: todayKey(now),
        nowTime: nowTime(now),
        time: saved.time,
        hideAmounts: saved.hideAmounts,
      })
    );
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  // Saves a change, books the notifications again to match, and shows the new state.
  async function save(changes) {
    setError("");
    await setNotifySettings(db, changes);
    await rebookNotifications(db);
    await refresh();
  }

  async function turn(value) {
    if (value === "on" && !(await askPermission())) {
      setError(
        "Notifications are blocked for this app. To allow them: phone Settings → Apps → Finance Manager → Notifications."
      );
      return;
    }
    await save({ on: value === "on" });
  }

  if (!settings) return null;
  const today = todayKey();

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Notifications</Text>
      <Text style={styles.body}>
        A notification on the day each repeating payment is due, like your salary, pocket money or Netflix. It works
        without the internet: the phone books them itself.
      </Text>
      <Segmented
        options={[
          { value: "off", label: "Off", colour: "muted" },
          { value: "on", label: "On", colour: "accent" },
        ]}
        value={settings.on ? "on" : "off"}
        onChange={turn}
      />
      {error !== "" && <Text style={styles.error}>{error}</Text>}

      {settings.on && (
        <>
          <View style={styles.row}>
            <Text style={styles.label}>At</Text>
            <TimeField value={settings.time} now={false} onChange={(time) => save({ time })} />
          </View>

          <Pressable
            onPress={() => save({ hideAmounts: !settings.hideAmounts })}
            accessibilityRole="checkbox"
            aria-checked={settings.hideAmounts}
            style={styles.check}
          >
            <Ionicons
              name={settings.hideAmounts ? "checkbox" : "square-outline"}
              size={22}
              color={settings.hideAmounts ? colours.accent : colours.muted}
            />
            <View style={styles.checkText}>
              <Text style={styles.checkTitle}>Hide amounts</Text>
              <Text style={styles.hint}>“Netflix is due today” without the ₹, for when others can see your screen.</Text>
            </View>
          </Pressable>

          <Text style={styles.label}>Coming up</Text>
          {upcoming.length === 0 ? (
            <Text style={styles.hint}>No repeating payments are due in the next 60 days.</Text>
          ) : (
            upcoming.slice(0, SHOWN).map((notification) => (
              <View key={notification.id} style={styles.upcoming}>
                <Text style={styles.when}>
                  {dayLabel(notification.date, today)} · {timeLabel(notification.time)}
                </Text>
                <Text style={styles.what} numberOfLines={1}>{notification.title}</Text>
              </View>
            ))
          )}
          {upcoming.length > SHOWN && (
            <Text style={styles.hint}>
              and {upcoming.length - SHOWN} more in the next 60 days.
            </Text>
          )}
          {Platform.OS === "web" && (
            <Text style={styles.hint}>This is the preview: real notifications only appear on the phone.</Text>
          )}
        </>
      )}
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
  label: { fontSize: 13, fontWeight: "600", color: colours.muted },
  hint: { fontSize: 13, lineHeight: 18, color: colours.muted },
  error: { fontSize: 14, fontWeight: "600", color: colours.bad },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  check: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  checkText: { flex: 1, minWidth: 0, gap: 2 },
  checkTitle: { fontSize: 15, fontWeight: "600", color: colours.ink },
  upcoming: { borderLeftWidth: 3, borderLeftColor: colours.accent, paddingLeft: space.sm, gap: 2 },
  when: { fontSize: 12, color: colours.muted },
  what: { fontSize: 15, fontWeight: "600", color: colours.ink },
});
