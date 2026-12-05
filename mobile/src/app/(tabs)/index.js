import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import AllowanceCard from "../../allowance/AllowanceCard";
import { allowanceInputs, setAddLeftover, setBudget, setKeepAside } from "../../allowance/allowanceDb";
import BackupReminder from "../../backup/BackupReminder";
import { reminderFor, snoozeReminder } from "../../backup/reminder";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";
import MonthSwitcher from "../../components/MonthSwitcher";
import Segmented from "../../components/Segmented";
import Toast from "../../components/Toast";
import CategoryDonut from "../../dashboard/CategoryDonut";
import {
  byCategory,
  byMethod,
  byTag,
  currenciesIn,
  monthSummary,
  subscriptionsTrend,
  trend,
} from "../../dashboard/dashboardDb";
import LabelBars from "../../dashboard/LabelBars";
import MonthBars from "../../dashboard/MonthBars";
import { monthLabel, monthOf, shortMonthLabel, todayKey } from "../../dates";
import { DEFAULT_CURRENCY, formatMoney } from "../../money";
import { rebookQuietly } from "../../notifications/rebook";
import OwedCard from "../../owed/OwedCard";
import { listOwed, recordPayback } from "../../owed/owedDb";
import { UNCATEGORISED } from "../../payments/paymentsDb";
import { listRecurring } from "../../recurring/recurringDb";
import { summarise } from "../../recurring/summary";
import { paletteColour, radius, space, useColours, useStyles } from "../../theme";
import YourMoneyCard from "../../yourMoney/YourMoneyCard";
import { addCheck, yourMoney } from "../../yourMoney/yourMoneyDb";

const TYPES = [
  { value: "expense", label: "Spending", colour: "accent" },
  { value: "income", label: "Income", colour: "good" },
];

// What the bars in the six-month charts show.
const IN_AND_OUT = [
  { key: "received", label: "Received", colour: "good" },
  { key: "spent", label: "Spent", colour: "accent" },
];
const SUBSCRIPTIONS = [{ key: "total", label: "Subscriptions", colour: "purple" }];

// The Home tab: the dashboard for one month. For this month: all your money, Safe to spend
// today and who owes you. Then what came in and went out, how much you kept, what
// subscriptions cost, where the money went by category, tag and payment method, and the six
// months up to the chosen one.
export default function HomeScreen() {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const router = useRouter();
  const thisMonth = monthOf(todayKey());
  const [month, setMonth] = useState(thisMonth);
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  const [type, setType] = useState("expense"); // the category chart: spending or income
  const [data, setData] = useState(null); // null until the first answers arrive
  const [changes, setChanges] = useState(0); // goes up after saving a setting, to load again
  const [reminder, setReminder] = useState(null); // the backup banner, or null for none
  const [toast, setToast] = useState(null);
  const today = todayKey();
  // A message sent here, like "Recorded: Mom paid back ₹840" after the notification's button.
  const params = useLocalSearchParams();

  useEffect(() => {
    if (params.message) setToast({ id: params.at, tone: "good", message: params.message });
  }, [params.at, params.message]);

  // Hide the message 4 seconds after it appears.
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Ask the database each time Home comes into view and whenever the month, currency or
  // chart type changes. An older answer that arrives late is ignored.
  useFocusEffect(
    useCallback(() => {
      let current = true;
      async function load() {
        const [used, summary, breakdown, recurring, months, subscriptionMonths, tags, methods, allowance, backupDue, owed, money] = await Promise.all([
          currenciesIn(db, month),
          monthSummary(db, month, currency),
          byCategory(db, month, currency, type),
          listRecurring(db),
          trend(db, month, currency),
          subscriptionsTrend(db, month, currency),
          byTag(db, month, currency),
          byMethod(db, month, currency),
          allowanceInputs(db, todayKey(), currency), // always about this month
          reminderFor(db), // is a backup due?
          listOwed(db), // who owes you what
          yourMoney(db, currency), // all your money, month by month
        ]);
        const subscriptions = summarise(recurring, "expense").find((group) => group.currency === currency);
        if (current) {
          setReminder(backupDue);
          setData({
            currencies: [...new Set([...used, DEFAULT_CURRENCY])].sort(),
            summary,
            breakdown,
            subscriptionsMonthly: subscriptions ? subscriptions.monthly : 0,
            months,
            subscriptionMonths,
            tags,
            methods,
            allowance,
            owed: owed.filter((group) => group.currency === currency),
            money,
          });
        }
      }
      load();
      return () => {
        current = false;
      };
    }, [db, month, currency, type, changes])
  );

  // "Start from" on the Safe to spend card: a monthly budget (or null for money coming in),
  // how much to keep aside, and whether to add what was left from earlier months (both only
  // used without a budget).
  async function saveStart({ budget, keepAside, addLeftover }) {
    await setBudget(db, currency, budget);
    await setKeepAside(db, currency, keepAside);
    await setAddLeftover(db, currency, addLeftover);
    setChanges((count) => count + 1);
  }

  // "Mom paid me back" on the Owed to you card: add the payback, then book fewer reminders.
  async function received(group, amount) {
    const saved = await recordPayback(db, { personId: group.personId, currency: group.currency, amount });
    if (saved) {
      setToast({ id: Date.now(), tone: "good", message: `Recorded: ${saved.name} ${formatMoney(saved.amount_minor, saved.currency)}` });
    }
    rebookQuietly(db);
    setChanges((count) => count + 1);
  }

  // "Set it" or "Correct it" on Your money: what you really have now.
  async function saveCheck(amount) {
    const result = await addCheck(db, currency, amount);
    setChanges((count) => count + 1);
    return result;
  }

  // The banner's buttons. "Back up now" opens Settings with the password form already open
  // (`at` is new each time, so tapping it twice still opens the form).
  function backUpNow() {
    router.push({ pathname: "/settings", params: { backup: "now", at: String(Date.now()) } });
  }

  // Hide the banner straight away, then remember "not today" so it stays hidden.
  async function notNow() {
    setReminder(null);
    await snoozeReminder(db, todayKey());
  }

  // "See these payments": the Payments tab, filtered to this month and category.
  // `at` is new each time, so tapping the same category twice still applies the filter.
  function openPayments(category) {
    router.push({
      pathname: "/payments",
      params: { month, categoryId: String(category.id ?? UNCATEGORISED), categoryLabel: category.label, at: Date.now() },
    });
  }

  if (!data) return <View style={styles.screen} />;
  const { summary, breakdown } = data;

  return (
    <View style={styles.screen}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        {reminder && <BackupReminder reminder={reminder} onBackUp={backUpNow} onNotNow={notNow} />}

        {/* Everything below the banner. LinearTransition: when the banner goes, this block
            slides up smoothly instead of jumping. */}
        <Animated.View layout={LinearTransition.duration(250)} style={styles.stack}>
          <MonthSwitcher month={month} thisMonth={thisMonth} onChange={setMonth} />

          {/* Only shown once payments in another currency exist (euros in Germany, say). */}
          {data.currencies.length > 1 && (
            <Segmented
              options={data.currencies.map((code) => ({ value: code, label: code, colour: colours.accent }))}
              value={currency}
              onChange={setCurrency}
            />
          )}

          {/* Your money, Safe to spend and Owed to you are about now, so they show only for this month. */}
          {month === thisMonth && (
            <YourMoneyCard
              money={data.money}
              owed={data.owed}
              currency={currency}
              onOpen={() => router.push({ pathname: "/your-money", params: { currency } })}
              onSaveCheck={saveCheck}
            />
          )}

          {month === thisMonth && (
            <AllowanceCard inputs={data.allowance} currency={currency} today={today} onSaveStart={saveStart} />
          )}

          {month === thisMonth && data.owed.length > 0 && (
            <OwedCard groups={data.owed} today={today} onReceived={received} />
          )}

          <View style={styles.card}>
            <View style={styles.totals}>
              <Total label="Spent" value={formatMoney(summary.spent, currency)} />
              <Total label="Received" value={formatMoney(summary.received, currency)} colour={colours.good} />
              <Total
                label="Saved"
                value={formatMoney(summary.saved, currency)}
                colour={summary.saved < 0 ? colours.bad : colours.ink}
              />
            </View>
            <Text style={styles.body}>{savingsText(summary.savingsRate)}</Text>
            <Pressable
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
              onPress={() => router.push("/subscriptions")}
              accessibilityRole="link"
            >
              <Ionicons name="repeat" size={18} color={colours.accent} />
              <Text style={styles.linkText}>
                Subscriptions and bills: {formatMoney(data.subscriptionsMonthly, currency)} a month
              </Text>
              <Ionicons name="chevron-forward" size={18} color={colours.muted} />
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={styles.title}>{type === "income" ? "Where your money came from" : "Where your money went"}</Text>
            <Segmented options={TYPES} value={type} onChange={setType} />
            {breakdown.total > 0 ? (
              <CategoryDonut
                breakdown={breakdown}
                currency={currency}
                label={type === "income" ? "received" : "spent"}
                onOpenPayments={openPayments}
              />
            ) : (
              <Text style={styles.body}>
                {type === "income" ? "Nothing came in" : "Nothing spent"} in {monthLabel(month)} yet.
              </Text>
            )}
          </View>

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
                <Text style={styles.hint}>
                  A payment with two tags counts in both, so tags can add up to more than you spent.
                </Text>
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
        </Animated.View>
      </ScrollView>
      {toast && <Toast key={toast.id} message={toast.message} tone={toast.tone} />}
    </View>
  );
}

/** The savings rate in words. */
function savingsText(rate) {
  if (rate === null) return "No money came in this month, so there’s no savings rate.";
  if (rate >= 0) return `You kept ${rate}% of what came in.`;
  return `You spent ${-rate}% more than came in.`;
}

function Total({ label, value, colour = "ink" }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.total}>
      <Text style={styles.totalLabel}>{label}</Text>
      <Text style={[styles.totalValue, { color: paletteColour(colours, colour) }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xl * 2 },
  stack: { gap: space.md },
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
  totals: { flexDirection: "row", gap: space.md },
  total: { flex: 1, minWidth: 0, gap: 2 },
  totalLabel: { fontSize: 13, fontWeight: "600", color: colours.muted },
  totalValue: { fontSize: 17, fontWeight: "700", fontVariant: ["tabular-nums"] },
  link: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingTop: space.xs },
  pressed: { opacity: 0.7 },
  linkText: { flex: 1, fontSize: 15, fontWeight: "600", color: colours.accent },
  label: { fontSize: 13, fontWeight: "600", color: colours.muted },
  hint: { fontSize: 13, lineHeight: 18, color: colours.muted },
  rates: { flexDirection: "row" },
  rate: { flex: 1, alignItems: "center", gap: 2 },
  rateMonth: { fontSize: 12, color: colours.muted },
  rateValue: { fontSize: 14, fontWeight: "700", color: colours.ink, fontVariant: ["tabular-nums"] },
});
