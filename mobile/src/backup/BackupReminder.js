import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, FadeOut } from "react-native-reanimated";
import Button from "../components/Button";
import { radius, space, useColours, useStyles } from "../theme";

/**
 * The banner at the top of Home when a backup is due.
 * reminder: from reminderFor ({ kind: "never" } or { kind: "old", days }).
 * onBackUp: "Back up now"; onNotNow: hide it until tomorrow.
 */
export default function BackupReminder({ reminder, onBackUp, onNotNow }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const title =
    reminder.kind === "never"
      ? "You haven’t made a backup yet"
      : `Your last backup was ${reminder.days} ${reminder.days === 1 ? "day" : "days"} ago`;
  const body =
    reminder.kind === "never"
      ? "Your payments live only on this phone. A backup file keeps a copy safe if the phone is lost."
      : "Payments you’ve added since then aren’t in any backup yet.";

  return (
    <Animated.View
      entering={FadeInDown.duration(300)}
      exiting={FadeOut.duration(200)}
      style={styles.banner}
      accessibilityRole="alert"
    >
      <View style={styles.top}>
        <Ionicons name="cloud-offline-outline" size={22} color={colours.bad} />
        <View style={styles.text}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.body}>{body}</Text>
        </View>
      </View>
      <View style={styles.row}>
        <Button label="Back up now" onPress={onBackUp} />
        <Button label="Not now" outline onPress={onNotNow} />
      </View>
    </Animated.View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  banner: {
    backgroundColor: colours.warnSoft, // a pale version of the warning colour
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.warnLine,
    padding: space.lg,
    gap: space.md,
  },
  top: { flexDirection: "row", gap: space.md },
  text: { flex: 1, minWidth: 0, gap: space.xs },
  title: { fontSize: 16, fontWeight: "700", color: colours.ink },
  body: { fontSize: 14, lineHeight: 20, color: colours.muted },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
