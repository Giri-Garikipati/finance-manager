import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { formatMoney } from "../money";
import { paletteColour, radius, space, useColours, useStyles } from "../theme";

/**
 * A list of amounts with a bar under each, for tags and payment methods. The bars grow
 * to their length when they appear or the month changes (Reanimated runs that on the
 * phone's animation side, so it stays smooth). The longest bar is the largest amount.
 *
 * items: [{ name, total, share, count }], largest first; prefix: shown before names ("#")
 */
export default function LabelBars({ items, currency, colour = "accent", prefix = "" }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [trackWidth, setTrackWidth] = useState(0); // measured once it's on screen
  const largest = items[0]?.total ?? 0;

  return (
    <View style={styles.list} onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}>
      {items.map((item) => (
        <View key={item.name} style={styles.item}>
          <View style={styles.row}>
            <Text style={styles.name} numberOfLines={1}>
              {prefix}
              {item.name}
            </Text>
            <Text style={styles.amount}>{formatMoney(item.total, currency)}</Text>
            <Text style={styles.share}>{item.share === null ? "—" : `${item.share}%`}</Text>
          </View>
          <Bar length={largest > 0 ? (trackWidth * item.total) / largest : 0} colour={paletteColour(colours, colour)} />
        </View>
      ))}
    </View>
  );
}

/** One bar, animating from its old length to `length` (in pixels). */
function Bar({ length, colour }) {
  const styles = useStyles(makeStyles);
  const width = useSharedValue(0);
  useEffect(() => {
    width.value = withTiming(length, { duration: 600 });
  }, [length, width]);
  const animatedStyle = useAnimatedStyle(() => ({ width: width.value }));
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.bar, { backgroundColor: colour }, animatedStyle]} />
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  list: { gap: space.md },
  item: { gap: space.xs },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  name: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: "600", color: colours.ink },
  amount: { fontSize: 15, fontWeight: "600", color: colours.ink, fontVariant: ["tabular-nums"] },
  share: { width: 40, textAlign: "right", fontSize: 13, color: colours.muted, fontVariant: ["tabular-nums"] },
  track: { height: 8, borderRadius: radius, backgroundColor: colours.ground, overflow: "hidden" },
  bar: { height: 8, borderRadius: radius },
});
