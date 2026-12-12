import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import MonthPicker from "../components/MonthPicker";
import { byMethod, byTag, subscriptionsTrend, trend } from "../dashboard/dashboardDb";
import LabelBars from "../dashboard/LabelBars";
import MonthBars from "../dashboard/MonthBars";
import { monthLabel, monthOf, shortMonthLabel, todayKey } from "../dates";
import { DEFAULT_CURRENCY } from "../money";
import { paymentMonthRange } from "../payments/paymentsDb";
import { radius, space, useColours, useStyles } from "../theme";

// What the bars in the six-month charts show.
const IN_AND_OUT = [
  { key: "received", label: "Received", colour: "good" },
  { key: "spent", label: "Spent", colour: "accent" },
];
const SUBSCRIPTIONS = [{ key: "total", label: "Subscriptions", colour: "purple" }];

// "More charts" (opened from Home, starting at the month Home showed): the six months up to
// the chosen one with their savings rates, what subscriptions charged each month, and that
// month's spending by tag and by payment method.
export default function ChartsScreen() {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const params = useLocalSearchParams();
  const thisMonth = monthOf(todayKey());
  const currency = params.currency ?? DEFAULT_CURRENCY;
  const [month, setMonth] = useState(params.month ?? thisMonth);
  const [data, setData] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      Promise.all([
        trend(db, month, currency),
        subscriptionsTrend(db, month, currency),
        byTag(db, month, currency),
        byMethod(db, month, currency),
        paymentMonthRange(db),
      ]).then(([months, subscriptionMonths, tags, methods, range]) => {
        if (current) setData({ months, subscriptionMonths, tags, methods, range });
      });
      return () => {
        current = false;
      };
    }, [db, month, currency])
  );

  if (!data) return <View style={styles.screen} />;
  const { range } = data;
  const firstMonth = range && range.first < thisMonth ? range.first : thisMonth;
  const lastMonth = range && range.last > thisMonth ? range.last : thisMonth;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <MonthPicker month={month} thisMonth={thisMonth} min={firstMonth} max={lastMonth} onChange={setMonth} />

      <View style={styles.card}>
        <Text style={styles.title}>The last 6 months</Text>
        <MonthBars months={data.months} series={IN_AND_OUT} currency={currency} />
        <Text style={styles.label}>Savings rate</Text>
        <View style={styles.rates}>
          {data.months.map((one) => (
            <View key={one.month} style={styles.rate}>
              <Text style={styles.rateMonth}>{shortMonthLabel(one.month)}</Text>
              <Text style={[styles.rateValue, one.savingsRate < 0 && { color: colours.bad }]}>
                {one.savingsRate === null ? "—" : `${one.savingsRate}%`}
              </Text>
            </View>
          ))}
        </View>
        <Text style={styles.hint}>“—” means nothing came in that month, so there’s no rate.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Subscriptions each month</Text>
        <Text style={styles.hint}>What repeating payments actually charged, including ones you’ve since cancelled.</Text>
        <MonthBars months={data.subscriptionMonths} series={SUBSCRIPTIONS} currency={currency} />
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>By tag</Text>
        {data.tags.length > 0 ? (
          <>
            <LabelBars items={data.tags} currency={currency} colour="teal" prefix="#" />
            <Text style={styles.hint}>A payment with two tags counts in both, so tags can add up to more than you spent.</Text>
          </>
        ) : (
          <Text style={styles.body}>No tagged spending in {monthLabel(month)}.</Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>By payment method</Text>
        {data.methods.length > 0 ? (
          <LabelBars items={data.methods} currency={currency} />
        ) : (
          <Text style={styles.body}>Nothing spent in {monthLabel(month)}.</Text>
        )}
      </View>
    </ScrollView>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xl * 2 },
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
  rates: { flexDirection: "row" },
  rate: { flex: 1, alignItems: "center", gap: 2 },
  rateMonth: { fontSize: 12, color: colours.muted },
  rateValue: { fontSize: 14, fontWeight: "700", color: colours.ink, fontVariant: ["tabular-nums"] },
});
