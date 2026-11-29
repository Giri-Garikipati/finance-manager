import { StyleSheet, View } from "react-native";
import { useScheme } from "../appearance/ThemeProvider";
import { nowTime } from "../dates";
import { radius, space, useColours, useStyles } from "../theme";

/**
 * The time of a payment IN THE BROWSER (the preview): the browser's own time box.
 * Same inputs as TimeField.js on the phone. For a new payment with no time picked, it shows
 * the current time, which is what gets saved if you leave it.
 */
export default function TimeField({ value, now, onChange }) {
  const colours = useColours();
  const scheme = useScheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.box}>
      {/* A plain web <input type="time">: React Native for web lets a .web.js file use it.
          The browser adds its own clock button, so there's no icon of ours here. */}
      <input
        type="time"
        aria-label="Time"
        value={value ?? (now ? nowTime() : "")}
        onChange={(event) => event.target.value && onChange(event.target.value)}
        style={{
          border: "none",
          outline: "none",
          background: "transparent",
          color: colours.ink,
          fontSize: 16,
          fontWeight: 600,
          // The same font as the rest of the app (the box would otherwise use the browser's).
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
          colorScheme: scheme, // the browser's clock pop-up follows light or dark too
          width: 118,
        }}
      />
    </View>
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
});
