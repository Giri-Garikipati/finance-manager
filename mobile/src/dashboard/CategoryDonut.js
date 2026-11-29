import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { PieChart } from "react-native-gifted-charts";
import Animated, { FadeIn } from "react-native-reanimated";
import { formatMoney } from "../money";
import { space, useColours, useStyles } from "../theme";

// One colour per slice, largest category first; anything after these shares the grey
// "Other categories" slice, so the ring stays readable.
// (colours.slices and colours.sliceOther in theme.js, lighter in dark mode).

/**
 * A donut chart (a ring split into slices) of where money went, with a list under it.
 * Tapping a category shows its sub-categories and a "See these payments" link.
 *
 * breakdown: { total, mains } from byCategory (dashboardDb.js)
 * label:     the word in the middle of the ring: "spent" or "received"
 * onOpenPayments({ id, label }): opens the Payments tab filtered to that category
 */
export default function CategoryDonut({ breakdown, currency, label, onOpenPayments }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [openId, setOpenId] = useState(undefined); // the main category whose details are shown
  const { total, mains } = breakdown;
  const colourOf = (index) => colours.slices[index] ?? colours.sliceOther;

  const slices = mains.slice(0, colours.slices.length).map((main, index) => ({
    value: main.total,
    color: colourOf(index),
    focused: main.id === openId, // the open category's slice stands out a little
  }));
  const rest = mains.slice(colours.slices.length).reduce((sum, main) => sum + main.total, 0);
  if (rest > 0) slices.push({ value: rest, color: colours.sliceOther });

  return (
    <View style={styles.wrap}>
      <View style={styles.chart}>
        <PieChart
          data={slices}
          donut
          radius={96}
          innerRadius={64}
          extraRadius={6}
          isAnimated
          animationDuration={700}
          strokeWidth={2}
          strokeColor={colours.surface}
          innerCircleColor={colours.surface}
          centerLabelComponent={() => (
            <View style={styles.center}>
              <Text style={styles.centerAmount}>{formatMoney(total, currency)}</Text>
              <Text style={styles.centerLabel}>{label}</Text>
            </View>
          )}
        />
      </View>

      {mains.map((main, index) => {
        const open = openId === main.id;
        return (
          <View key={String(main.id)}>
            <Pressable
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              onPress={() => setOpenId(open ? undefined : main.id)}
              accessibilityRole="button"
              aria-expanded={open}
              accessibilityLabel={`${main.name}, ${formatMoney(main.total, currency)}, ${main.share} percent`}
            >
              <View style={[styles.dot, { backgroundColor: colourOf(index) }]} />
              <Text style={styles.name} numberOfLines={1}>
                {main.name}
              </Text>
              <Text style={styles.amount}>{formatMoney(main.total, currency)}</Text>
              <Text style={styles.share}>{main.share}%</Text>
              <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={colours.muted} />
            </Pressable>

            {open && (
              <Animated.View entering={FadeIn.duration(200)} style={styles.details}>
                {main.subs.map((sub) => (
                  <Detail key={sub.id} name={sub.name} amount={formatMoney(sub.total, currency)} />
                ))}
                {main.id !== null && main.direct > 0 && (
                  <Detail name={`${main.name} (no sub-category)`} amount={formatMoney(main.direct, currency)} />
                )}
                <Pressable
                  style={styles.link}
                  onPress={() => onOpenPayments({ id: main.id, label: main.name })}
                  accessibilityRole="link"
                >
                  <Text style={styles.linkText}>See these payments</Text>
                  <Ionicons name="arrow-forward" size={16} color={colours.accent} />
                </Pressable>
              </Animated.View>
            )}
          </View>
        );
      })}
    </View>
  );
}

function Detail({ name, amount }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.detail}>
      <Text style={styles.detailName} numberOfLines={1}>
        {name}
      </Text>
      <Text style={styles.detailAmount}>{amount}</Text>
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  wrap: { gap: space.xs },
  chart: { alignItems: "center", paddingVertical: space.md },
  center: { alignItems: "center" },
  centerAmount: { fontSize: 17, fontWeight: "700", color: colours.ink, fontVariant: ["tabular-nums"] },
  centerLabel: { fontSize: 12, color: colours.muted },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.sm },
  pressed: { opacity: 0.7 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  name: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: "600", color: colours.ink },
  amount: { fontSize: 15, fontWeight: "600", color: colours.ink, fontVariant: ["tabular-nums"] },
  share: { width: 40, textAlign: "right", fontSize: 13, color: colours.muted, fontVariant: ["tabular-nums"] },
  details: { paddingLeft: space.xl, paddingBottom: space.sm, gap: space.xs },
  detail: { flexDirection: "row", gap: space.sm },
  detailName: { flex: 1, minWidth: 0, fontSize: 14, color: colours.muted },
  detailAmount: { fontSize: 14, color: colours.muted, fontVariant: ["tabular-nums"] },
  link: { flexDirection: "row", alignItems: "center", gap: space.xs, paddingTop: space.xs },
  linkText: { fontSize: 14, fontWeight: "600", color: colours.accent },
});
