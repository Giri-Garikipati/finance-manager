import Ionicons from "@expo/vector-icons/Ionicons";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text } from "react-native";
import { nowTime, timeLabel } from "../dates";
import { radius, space, useColours, useStyles } from "../theme";

/**
 * The time of a payment ON THE PHONE: a button showing "2:05 pm". Tapping it opens the
 * phone's own clock to pick a time. (The browser preview uses TimeField.web.js.)
 *
 * value:    "14:05", or null when no time is picked
 * now:      true for a new payment: no time picked means "the time when you save", and the
 *           button says "Now"; false: no time picked means none, and it says "Add time"
 * onChange: called with the picked time, like "14:05"
 */
export default function TimeField({ value, now, onChange }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [showingIos, setShowingIos] = useState(false); // the iPhone shows its picker in place

  // The picker works with a JavaScript Date; only its hours and minutes matter here.
  function asDate(time) {
    const [hours, minutes] = (time ?? nowTime()).split(":").map(Number);
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    return date;
  }

  function picked(event, date) {
    setShowingIos(false);
    if (event.type === "set" && date) onChange(nowTime(date)); // "dismissed" changes nothing
  }

  function open() {
    if (Platform.OS === "android") {
      // Android's clock dial, as a pop-up over the screen.
      DateTimePickerAndroid.open({ value: asDate(value), mode: "time", is24Hour: false, onChange: picked });
    } else {
      setShowingIos(true);
    }
  }

  return (
    <>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`Time: ${value ? timeLabel(value) : now ? "now" : "none"}`}
        style={({ pressed }) => [styles.box, pressed && styles.pressed]}
      >
        <Ionicons name="time-outline" size={18} color={colours.muted} />
        <Text style={styles.text}>{value ? timeLabel(value) : now ? "Now" : "Add time"}</Text>
      </Pressable>
      {showingIos && <DateTimePicker value={asDate(value)} mode="time" display="spinner" onChange={picked} />}
    </>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    backgroundColor: colours.surface,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: radius,
    paddingHorizontal: space.md,
    minHeight: 48,
  },
  pressed: { backgroundColor: colours.ground },
  text: { fontSize: 16, fontWeight: "600", color: colours.ink, fontVariant: ["tabular-nums"] },
});
