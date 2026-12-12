import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AllowanceCard from "../../allowance/AllowanceCard";
import { allowanceInputs, setAddLeftover, setBudget, setKeepAside } from "../../allowance/allowanceDb";
import BackupReminder from "../../backup/BackupReminder";
import { reminderFor, snoozeReminder } from "../../backup/reminder";
import LinkRow from "../../components/LinkRow";
import MonthPicker from "../../components/MonthPicker";
import Segmented from "../../components/Segmented";
import Toast from "../../components/Toast";
import CategoryDonut from "../../dashboard/CategoryDonut";
import { byCategory, currenciesIn, monthSummary } from "../../dashboard/dashboardDb";
import { longDateLabel, monthLabel, monthOf, todayKey } from "../../dates";
import { greeting } from "../../home/greeting";
import { DEFAULT_CURRENCY, formatMoney } from "../../money";
import { listOwed } from "../../owed/owedDb";
import { paymentMonthRange, UNCATEGORISED } from "../../payments/paymentsDb";
import { listRecurring } from "../../recurring/recurringDb";
import { summarise } from "../../recurring/summary";
import { paletteColour, radius, space, useColours, useStyles } from "../../theme";
import { yourMoney } from "../../yourMoney/yourMoneyDb";

const TYPES = [
  { value: "expense", label: "Spending", colour: "accent" },
  { value: "income", label: "Income", colour: "good" },
];

// The Home tab, kept short so it reads at a glance. A greeting and the month on top. For this
// month: Safe to spend today, then the month's three totals, one line each for Your money, Owed to you and
// Subscriptions (tap one for its details), and where the money went. The other charts are
// one tap away under "More charts".
export default function HomeScreen() {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const router = useRouter();
  const insets = useSafeAreaInsets(); // room for the phone's status bar, as Home has no title bar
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
        const [used, summary, breakdown, recurring, allowance, backupDue, owed, money, range] = await Promise.all([
          currenciesIn(db, month),
          monthSummary(db, month, currency),
          byCategory(db, month, currency, type),
          listRecurring(db),
          allowanceInputs(db, todayKey(), currency), // always about this month
          reminderFor(db), // is a backup due?
          listOwed(db), // who owes you what
          yourMoney(db, currency), // all your money, month by month
          paymentMonthRange(db), // which months the month picker offers
        ]);
        const subscriptions = summarise(recurring, "expense").find((group) => group.currency === currency);
        if (current) {
          setReminder(backupDue);
          setData({
            currencies: [...new Set([...used, DEFAULT_CURRENCY])].sort(),
            summary,
            breakdown,
            subscriptionsMonthly: subscriptions ? subscriptions.monthly : 0,
            allowance,
            owed: owed.filter((group) => group.currency === currency),
            money,
            range,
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

  // The banner's buttons. "Back up" opens Settings with the password form already open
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
  const { summary, breakdown, money, owed, range } = data;
  const show = (amount) => formatMoney(amount, currency);
  const owedTotal = owed.reduce((sum, group) => sum + group.owed, 0);
  // The month picker offers your first payment's month up to this one (or later, only when
  // payments were added ahead of time).
  const firstMonth = range && range.first < thisMonth ? range.first : thisMonth;
  const lastMonth = range && range.last > thisMonth ? range.last : thisMonth;

  return (
    <View style={styles.screen}>
      <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + space.lg }]}>
        <Animated.View entering={enter(0)} style={styles.header}>
          <View style={styles.hello}>
            <Text style={styles.greeting}>{greeting(new Date().getHours())}</Text>
            <Text style={styles.date}>{longDateLabel(today)}</Text>
          </View>
          <MonthPicker short align="end" month={month} thisMonth={thisMonth} min={firstMonth} max={lastMonth} onChange={setMonth} />
        </Animated.View>

        {reminder && <BackupReminder reminder={reminder} onBackUp={backUpNow} onNotNow={notNow} />}

        {/* Everything below the banner. LinearTransition: when the banner goes, this block
            slides up smoothly instead of jumping. Each part fades in a moment after the one
            above it (enter). */}
        <Animated.View layout={LinearTransition.duration(250)} style={styles.stack}>

          {/* Only shown once payments in another currency exist (euros in Germany, say). */}
          {data.currencies.length > 1 && (
            <Segmented
              options={data.currencies.map((code) => ({ value: code, label: code, colour: colours.accent }))}
              value={currency}
              onChange={setCurrency}
            />
          )}

          {/* Safe to spend is about today, so it shows only for this month. */}
          {month === thisMonth && (
            <Animated.View entering={enter(1)}>
              <AllowanceCard inputs={data.allowance} currency={currency} today={today} onSaveStart={saveStart} />
            </Animated.View>
          )}

          <Animated.View entering={enter(2)} style={[styles.card, styles.totals]}>
            <Total label="Spent" value={show(summary.spent)} />
            <Total label="Received" value={show(summary.received)} colour="good" />
            <Total
              label="Saved"
              value={show(summary.saved)}
              colour={summary.saved < 0 ? "bad" : "ink"}
              note={savedNote(summary.savingsRate)}
            />
          </Animated.View>

          {/* Your money and Owed to you are about now, so they show only for this month. */}
          {month === thisMonth && (
            <Animated.View entering={enter(3)} style={styles.list}>
              <LinkRow
                first
                icon="wallet-outline"
                title="Your money"
                value={money.checked ? show(money.now) : "Set it"}
                valueColour={!money.checked ? "accent" : money.now < 0 ? "bad" : "ink"}
                onPress={() => router.push({ pathname: "/your-money", params: { currency } })}
              />
              {owedTotal > 0 && (
                <LinkRow
                  icon="people-outline"
                  title="Owed to you"
                  hint={owed.map((group) => group.personName).join(", ")}
                  value={show(owedTotal)}
                  onPress={() => router.push({ pathname: "/owed", params: { currency } })}
                />
              )}
              <LinkRow
                icon="repeat"
                title="Subscriptions"
                hint="And bills, each month"
                value={show(data.subscriptionsMonthly)}
                onPress={() => router.push("/subscriptions")}
              />
            </Animated.View>
          )}

          <Animated.View entering={enter(4)} style={[styles.card, styles.padded]}>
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
          </Animated.View>

          <Animated.View entering={enter(5)} style={styles.list}>
            <LinkRow
              first
              icon="bar-chart-outline"
              title="More charts"
              hint="6 months, subscriptions, tags, payment methods"
              onPress={() => router.push({ pathname: "/charts", params: { month, currency } })}
            />
          </Animated.View>
        </Animated.View>
      </ScrollView>
      {toast && <Toast key={toast.id} message={toast.message} tone={toast.tone} />}
    </View>
  );
}

/** Home's parts fade in and rise a little, one after another (`step` 0 first). */
function enter(step) {
  return FadeInDown.delay(step * 70).duration(400);
}

/** The small line under Saved: "55% kept", "21% over", or nothing when no money came in. */
function savedNote(rate) {
  if (rate === null) return null;
  return rate >= 0 ? `${rate}% kept` : `${-rate}% over`;
}

function Total({ label, value, colour = "ink", note }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.total}>
      <Text style={styles.totalLabel}>{label}</Text>
      <Text style={[styles.totalValue, { color: paletteColour(colours, colour) }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {note ? <Text style={styles.totalNote}>{note}</Text> : null}
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xl * 2 },
  stack: { gap: space.md },
  header: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  hello: { flex: 1, minWidth: 0, gap: 2 },
  greeting: { fontSize: 24, fontWeight: "800", color: colours.ink, letterSpacing: -0.3 },
  date: { fontSize: 14, color: colours.muted },
  card: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
  },
  padded: { padding: space.lg, gap: space.md },
  list: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    overflow: "hidden",
  },
  title: { fontSize: 17, fontWeight: "700", color: colours.ink },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  totals: { flexDirection: "row", gap: space.md, padding: space.lg },
  total: { flex: 1, minWidth: 0, gap: 2 },
  totalLabel: { fontSize: 13, fontWeight: "600", color: colours.muted },
  totalValue: { fontSize: 17, fontWeight: "700", fontVariant: ["tabular-nums"] },
  totalNote: { fontSize: 12, color: colours.muted },
});
