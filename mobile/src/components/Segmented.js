import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { paletteColour, radius, useColours, useStyles } from "../theme";

/**
 * A row of choices where exactly one is picked, like  Expense | Income.
 * A coloured highlight slides to the picked one.
 *
 * options: [{ value: "expense", label: "Expense", colour: "accent" }, ...]
 *          colour: a palette name (see theme.js) or a colour like "#7C3AED"
 */
export default function Segmented({ options, value, onChange }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  // The switch's width, measured once it's on screen, so we know how far to slide.
  const [width, setWidth] = useState(0);
  const pickedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const segmentWidth = width / options.length;

  // A "shared value" lives on the phone's animation side, so the slide stays smooth
  // even while the app is busy. withTiming moves it to the new place over 220 ms.
  const position = useSharedValue(pickedIndex);
  useEffect(() => {
    position.value = withTiming(pickedIndex, { duration: 220 });
  }, [pickedIndex, position]);

  const highlightStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: position.value * segmentWidth }],
  }));

  return (
    <View style={styles.track} accessibilityRole="radiogroup">
      <View style={styles.row} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 && (
          <Animated.View
            style={[
              styles.highlight,
              { width: segmentWidth, backgroundColor: paletteColour(colours, options[pickedIndex].colour) },
              highlightStyle,
            ]}
          />
        )}
        {options.map((option) => {
          const picked = option.value === value;
          return (
            <Pressable
              key={option.value}
              style={styles.segment}
              onPress={() => onChange(option.value)}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              aria-checked={picked}
            >
              <Text style={[styles.label, picked && styles.labelPicked]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  track: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    padding: 4,
  },
  row: { flexDirection: "row" },
  highlight: { position: "absolute", top: 0, bottom: 0, left: 0, borderRadius: radius - 4 },
  segment: { flex: 1, paddingVertical: 10, alignItems: "center" },
  label: { fontSize: 15, fontWeight: "600", color: colours.muted },
  labelPicked: { color: colours.onAccent },
});
