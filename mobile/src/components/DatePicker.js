import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { addDays, addMonths, CALENDAR_DAYS, calendarWeeks, dayLabel, monthLabel, monthOf } from "../dates";
import { radius, space, useColours, useStyles } from "../theme";
import Sheet from "./Sheet";

/**
 * Picks a day. The date shows as one box: [ 📅 Today, 13 Dec ⌄ ]. Tapping it opens a
 * calendar from the bottom with "Today" and "Yesterday" at the top, then a whole month of
 * days, so a date weeks back is one tap (or one arrow and a tap) instead of many.
 *
 * value, today: dates like "2026-12-13"
 */
export default function DatePicker({ value, today, onChange }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(monthOf(value)); // the month the calendar shows

  function show() {
    setShown(monthOf(value));
    setOpen(true);
  }

  function pick(day) {
    setOpen(false);
    onChange(day);
  }

  const yesterday = addDays(today, -1);

  return (
    <>
      <Pressable
        onPress={show}
        style={({ pressed }) => [styles.box, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`Date: ${dayLabel(value, today)}. Pick another date`}
      >
        <Ionicons name="calendar-outline" size={18} color={colours.muted} />
        <Text style={styles.boxText} numberOfLines={1}>{dayLabel(value, today)}</Text>
        <Ionicons name="chevron-down" size={16} color={colours.muted} />
      </Pressable>

      <Sheet visible={open} title="Pick a date" onClose={() => setOpen(false)}>
        <View style={styles.quick}>
          <QuickDay label="Today" selected={value === today} onPress={() => pick(today)} />
          <QuickDay label="Yesterday" selected={value === yesterday} onPress={() => pick(yesterday)} />
        </View>

        <View style={styles.monthRow}>
          <Pressable onPress={() => setShown(addMonths(shown, -1))} style={styles.arrow} accessibilityRole="button" accessibilityLabel="Month before">
            <Ionicons name="chevron-back" size={22} color={colours.accent} />
          </Pressable>
          <Text style={styles.monthName}>{monthLabel(shown)}</Text>
          <Pressable onPress={() => setShown(addMonths(shown, 1))} style={styles.arrow} accessibilityRole="button" accessibilityLabel="Month after">
            <Ionicons name="chevron-forward" size={22} color={colours.accent} />
          </Pressable>
        </View>

        <View style={styles.week}>
          {CALENDAR_DAYS.map((name) => (
            <Text key={name} style={styles.weekday}>{name}</Text>
          ))}
        </View>
        {calendarWeeks(shown).map((week, index) => (
          <View key={index} style={styles.week}>
            {week.map((day, place) =>
              day ? (
                <Pressable
                  key={day}
                  onPress={() => pick(day)}
                  style={styles.cell}
                  accessibilityRole="button"
                  accessibilityLabel={dayLabel(day, today)}
                  aria-selected={day === value}
                >
                  {({ pressed }) => (
                    <View style={[styles.day, day === today && styles.today, day === value && styles.selected, pressed && styles.pressed]}>
                      <Text style={[styles.dayText, day > today && styles.future, day === value && styles.selectedText]}>
                        {Number(day.slice(8))}
                      </Text>
                    </View>
                  )}
                </Pressable>
              ) : (
                <View key={`empty-${place}`} style={styles.cell} />
              )
            )}
          </View>
        ))}
      </Sheet>
    </>
  );
}

function QuickDay({ label, selected, onPress }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.selected, pressed && styles.pressed]}
      accessibilityRole="button"
      aria-selected={selected}
    >
      <Text style={[styles.chipText, selected && styles.selectedText]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
  },
  boxText: { flex: 1, fontSize: 16, fontWeight: "600", color: colours.ink },
  pressed: { opacity: 0.7 },
  quick: { flexDirection: "row", gap: space.sm },
  chip: {
    paddingVertical: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colours.line,
  },
  chipText: { fontSize: 15, fontWeight: "600", color: colours.ink },
  monthRow: { flexDirection: "row", alignItems: "center" },
  arrow: { padding: space.sm },
  monthName: { flex: 1, textAlign: "center", fontSize: 17, fontWeight: "700", color: colours.ink },
  week: { flexDirection: "row" },
  weekday: { flex: 1, textAlign: "center", fontSize: 12, fontWeight: "600", color: colours.muted },
  cell: { flex: 1, alignItems: "center" },
  day: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "transparent" },
  today: { borderColor: colours.accent },
  selected: { backgroundColor: colours.accent, borderColor: colours.accent },
  dayText: { fontSize: 16, color: colours.ink, fontVariant: ["tabular-nums"] },
  future: { color: colours.muted },
  selectedText: { color: colours.onAccent, fontWeight: "700" },
});
