import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { monthInRange, monthLabel, monthsOfYear, shortMonthLabel } from "../dates";
import { radius, space, useColours, useStyles } from "../theme";
import Sheet from "./Sheet";

/**
 * Picks a month. The month shows as one button: ( December 2026 ⌄ ). Tapping it opens a
 * sheet with the 12 months of a year, so any month is two taps away and nothing changes by
 * a stray tap. Months before `min` or after `max` are greyed out (on Home: before your first
 * payment, and the future, which has nothing in it yet).
 *
 * month, thisMonth, min, max: months like "2026-12" (min and max can be left out)
 * short: the button says "Dec 2026" (for Home's top line, next to the greeting)
 * align: "center" (the default) or "end" to sit on the right
 */
export default function MonthPicker({ month, thisMonth, min, max, short = false, align = "center", onChange }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(month.slice(0, 4))); // the year shown in the sheet

  function show() {
    setYear(Number(month.slice(0, 4)));
    setOpen(true);
  }

  function pick(picked) {
    setOpen(false);
    onChange(picked);
  }

  // The year arrows only go where there's a month you can pick.
  const canGoBack = !min || `${year - 1}-12` >= min;
  const canGoOn = !max || `${year + 1}-01` <= max;
  const away = month !== thisMonth && monthInRange(thisMonth, min, max);

  return (
    <View style={[styles.wrap, align === "end" && styles.end]}>
      <Pressable
        onPress={show}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`${monthLabel(month)}. Pick another month`}
      >
        <Text style={styles.buttonText}>{short ? `${shortMonthLabel(month)} ${month.slice(0, 4)}` : monthLabel(month)}</Text>
        <Ionicons name="chevron-down" size={18} color={colours.accent} />
      </Pressable>
      {away && (
        <Pressable onPress={() => onChange(thisMonth)} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.back}>Back to this month</Text>
        </Pressable>
      )}

      <Sheet visible={open} title="Pick a month" onClose={() => setOpen(false)}>
        <View style={styles.yearRow}>
          <YearArrow icon="chevron-back" label="Year before" enabled={canGoBack} onPress={() => setYear(year - 1)} />
          <Text style={styles.year}>{year}</Text>
          <YearArrow icon="chevron-forward" label="Year after" enabled={canGoOn} onPress={() => setYear(year + 1)} />
        </View>

        <View style={styles.grid}>
          {monthsOfYear(year).map((one) => {
            const enabled = monthInRange(one, min, max);
            const selected = one === month;
            return (
              <Pressable
                key={one}
                onPress={() => pick(one)}
                disabled={!enabled}
                style={({ pressed }) => [
                  styles.month,
                  one === thisMonth && styles.thisMonth,
                  selected && styles.selected,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={monthLabel(one)}
                aria-selected={selected}
                aria-disabled={!enabled}
              >
                <Text style={[styles.monthText, selected && styles.selectedText, !enabled && styles.disabledText]}>
                  {shortMonthLabel(one)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {month !== thisMonth && monthInRange(thisMonth, min, max) && (
          <Pressable onPress={() => pick(thisMonth)} style={styles.today} accessibilityRole="button">
            <Text style={styles.back}>Go to this month</Text>
          </Pressable>
        )}
      </Sheet>
    </View>
  );
}

function YearArrow({ icon, label, enabled, onPress }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <Pressable onPress={onPress} disabled={!enabled} style={styles.arrow} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={24} color={enabled ? colours.accent : colours.line} />
    </Pressable>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  wrap: { alignItems: "center", gap: space.xs },
  end: { alignItems: "flex-end" },
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingVertical: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: 999,
    backgroundColor: colours.accentSoft,
  },
  buttonText: { fontSize: 17, fontWeight: "700", color: colours.ink },
  pressed: { opacity: 0.7 },
  back: { fontSize: 14, fontWeight: "600", color: colours.accent },
  yearRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xl },
  arrow: { padding: space.sm },
  year: { fontSize: 20, fontWeight: "700", color: colours.ink, fontVariant: ["tabular-nums"] },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: space.sm },
  month: {
    width: "33.33%",
    alignItems: "center",
    paddingVertical: space.md,
    borderRadius: radius,
    borderWidth: 2,
    borderColor: "transparent",
  },
  thisMonth: { borderColor: colours.accentSoft },
  selected: { backgroundColor: colours.accent, borderColor: colours.accent },
  monthText: { fontSize: 16, fontWeight: "600", color: colours.ink },
  selectedText: { color: colours.onAccent },
  disabledText: { color: colours.placeholder, opacity: 0.5 },
  today: { alignSelf: "center", padding: space.sm },
});
