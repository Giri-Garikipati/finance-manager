import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BarChart } from "react-native-gifted-charts";
import { shortMonthLabel } from "../dates";
import { paletteColour, space, useColours, useStyles } from "../theme";
import { compactMoney } from "./numbers";

const Y_LABEL_WIDTH = 44; // room for the side labels like "₹15k"

/**
 * A bar chart with one group of bars per month, growing in when it appears.
 *
 * months: [{ month: "2026-11", ...amounts in paise }], oldest first
 * series: which amount each bar in a group shows, like
 *         [{ key: "received", label: "Received", colour }, { key: "spent", label: "Spent", colour }]
 *
 * Bar heights are in whole rupees, worked out only for drawing; every amount shown as text
 * elsewhere still comes from the exact paise.
 */
export default function MonthBars({ months, series, currency }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [width, setWidth] = useState(0); // measured once it's on screen
  const barWidth = series.length === 1 ? 20 : 11;

  const data = months.flatMap((month) =>
    series.map((one, index) => ({
      value: month[one.key] / 100,
      frontColor: paletteColour(colours, one.colour),
      // The month's name sits under the first bar of its group; bars in a group touch.
      ...(index === 0 ? { label: shortMonthLabel(month.month), labelWidth: barWidth * series.length + 8 } : {}),
      ...(index < series.length - 1 ? { spacing: 2 } : {}),
    }))
  );

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 && (
        <BarChart
          data={data}
          width={width - Y_LABEL_WIDTH - space.sm}
          height={150}
          barWidth={barWidth}
          spacing={series.length === 1 ? 18 : 16}
          initialSpacing={8}
          endSpacing={4}
          roundedTop
          hideRules
          disableScroll
          noOfSections={3}
          yAxisThickness={0}
          xAxisThickness={1}
          xAxisColor={colours.line}
          yAxisLabelWidth={Y_LABEL_WIDTH}
          yAxisTextStyle={styles.axis}
          xAxisLabelTextStyle={styles.axis}
          formatYLabel={(label) => compactMoney(Number(label), currency)}
          isAnimated
          animationDuration={600}
        />
      )}
      {series.length > 1 && (
        <View style={styles.legend}>
          {series.map((one) => (
            <View key={one.key} style={styles.legendItem}>
              <View style={[styles.swatch, { backgroundColor: paletteColour(colours, one.colour) }]} />
              <Text style={styles.legendText}>{one.label}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  axis: { fontSize: 11, color: colours.muted },
  legend: { flexDirection: "row", gap: space.lg, paddingTop: space.sm },
  legendItem: { flexDirection: "row", alignItems: "center", gap: space.xs },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  legendText: { fontSize: 13, color: colours.muted },
});
