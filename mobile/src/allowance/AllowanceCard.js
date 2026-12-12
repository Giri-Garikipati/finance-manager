import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Button from "../components/Button";
import CountUp from "../components/CountUp";
import Segmented from "../components/Segmented";
import { dayLabel, monthDays, monthOf } from "../dates";
import { formatMoney, toAmountText } from "../money";
import { radius, space, useColours, useStyles } from "../theme";
import { dailyAllowance, moneyThisMonth, monthParts, parseBudget, parseKeepAside } from "./allowance";

// The month bar's pieces, each with its palette colour (barSpent... in theme.js).
const PIECES = [
  { key: "spent", label: "Spent", colour: "barSpent" },
  { key: "due", label: "Bills due", colour: "barDue" },
  { key: "aside", label: "Kept aside", colour: "barAside" },
  { key: "today", label: "Today", colour: "barToday" },
  { key: "later", label: "Other days", colour: "barLater" },
];

/**
 * "Safe to spend today": how much you can spend today, how much of it is left, and (tap
 * "How it's worked out") the sum behind it, as a coloured bar and four short lines, and
 * "Start from", which picks where the month's money comes from: money coming in, or a budget.
 *
 * inputs: from allowanceInputs (allowanceDb.js)
 * onSaveStart({ budget, keepAside }): saves the budget (null for none) and keep-aside amount
 */
export default function AllowanceCard({ inputs, currency, today, onSaveStart }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [showHow, setShowHow] = useState(false);
  const [editing, setEditing] = useState(false);
  const money = (amount) => formatMoney(amount, currency);

  const { left, perDay, leftToday } = dailyAllowance(inputs);
  const over = leftToday < 0;
  // How full the "today" bar is: what you've spent of today's amount (full when over).
  const fraction = perDay > 0 ? Math.min(inputs.spentToday / perDay, 1) : inputs.spentToday > 0 ? 1 : 0;

  return (
    <View style={styles.card}>
      <Text style={styles.label}>Safe to spend today</Text>
      <CountUp value={perDay} format={money} style={styles.big} />
      {left <= 0 && (
        <Text style={[styles.body, styles.bad]}>
          Nothing is left for the rest of this month{left < 0 ? `: you’re ${money(-left)} over.` : "."}
        </Text>
      )}

      <View style={styles.todayRow}>
        <Text style={styles.today}>Spent today {money(inputs.spentToday)}</Text>
        <Text style={[styles.today, over ? styles.bad : styles.good]}>
          {over ? `${money(-leftToday)} over` : `${money(leftToday)} left`}
        </Text>
      </View>
      <Progress fraction={fraction} over={over} />

      <Pressable
        style={styles.toggle}
        onPress={() => setShowHow(!showHow)}
        accessibilityRole="button"
        aria-expanded={showHow}
      >
        <Text style={styles.link}>How it’s worked out</Text>
        <Ionicons name={showHow ? "chevron-up" : "chevron-down"} size={16} color={colours.accent} />
      </Pressable>

      {showHow && <HowItsWorkedOut inputs={inputs} today={today} money={money} />}

      {showHow && editing && (
        <StartEditor
          inputs={inputs}
          money={money}
          onCancel={() => setEditing(false)}
          onSave={async (choice) => {
            await onSaveStart(choice);
            setEditing(false);
          }}
        />
      )}
      {showHow && !editing && (
        <Pressable style={styles.start} onPress={() => setEditing(true)} accessibilityRole="button">
          <Ionicons name="options-outline" size={16} color={colours.muted} />
          <Text style={styles.startText}>{startText(inputs, money)}</Text>
          <Text style={styles.link}>Change</Text>
        </Pressable>
      )}
    </View>
  );
}

/** The coloured bar and the four lines: money − spent or due = left ÷ days = each day. */
function HowItsWorkedOut({ inputs, today, money }) {
  const styles = useStyles(makeStyles);
  const parts = monthParts(inputs);
  const { left, perDay } = dailyAllowance(inputs);
  const plain = (amount) => short(money(amount));
  const used = parts.spent + parts.due + parts.aside;

  // "₹2,000 came in + ₹15,000 still coming (Pocket money, 30 Nov)"
  const moneyDetail = inputs.budget
    ? "The budget you set for each month"
    : joinParts([
        `${plain(inputs.received)} came in`,
        inputs.stillComing > 0 && `${plain(inputs.stillComing)} still coming${namesText(inputs.upcomingIncome, today)}`,
        inputs.leftover > 0 && `${plain(inputs.leftover)} left from earlier months`,
      ]);
  // "₹6,065.10 spent + ₹130 bills due (Google One, 30 Nov)"
  const usedDetail = joinParts([
    `${plain(parts.spent)} spent before today`,
    parts.due > 0 && `${plain(parts.due)} bills due${namesText(inputs.upcomingBills, today)}`,
    parts.aside > 0 && `${plain(parts.aside)} kept aside`,
  ]);

  return (
    <Animated.View entering={FadeIn.duration(200)} style={styles.how}>
      <MonthBar parts={parts} spentToday={inputs.spentToday} />

      <SumLine sign="" title="Your money this month" detail={moneyDetail} amount={money(parts.start)} />
      <SumLine sign="−" title="Already spent or due" detail={usedDetail} amount={money(used)} />
      {left >= 0 ? (
        <SumLine sign="=" title={`Left for ${daysText(inputs.daysLeft)}`} detail={dayRange(inputs.daysLeft, today)} amount={money(left)} />
      ) : (
        <SumLine sign="=" title="Over by" detail="More is spent or due than your money this month" amount={money(-left)} tone="bad" />
      )}
      {left > 0 && (
        <SumLine
          sign="÷"
          title="Each day gets"
          detail={inputs.daysLeft > 1 ? `${plain(left)} ÷ ${inputs.daysLeft}, rounded down` : "Everything left is for today"}
          amount={money(perDay)}
          tone="good"
        />
      )}

      {parts.start === 0 && used === 0 && (
        <Text style={styles.hint}>Set a monthly budget below, or add your income, to see your daily amount.</Text>
      )}
      {left > 0 && inputs.daysLeft > 1 && (
        <Text style={styles.hint}>Spend less today and each day after gets a little more.</Text>
      )}
    </Animated.View>
  );
}

/**
 * The month's money as one bar: spent, bills due, kept aside, today, other days. Inside
 * today's piece, the darker part is what you've already spent today.
 */
function MonthBar({ parts, spentToday }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const shown = PIECES.filter((piece) => parts[piece.key] > 0);
  if (shown.length === 0) return null;
  const spentShare = parts.today > 0 ? Math.min(spentToday / parts.today, 1) : 0;
  return (
    <View style={styles.barArea}>
      <View style={styles.bar}>
        {shown.map((piece) => (
          <View key={piece.key} style={[styles.piece, { flex: parts[piece.key], backgroundColor: colours[piece.colour] }]}>
            {piece.key === "today" && spentShare > 0 && (
              <View style={[styles.spentToday, { width: `${spentShare * 100}%` }]} />
            )}
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        {shown.map((piece) => (
          <View key={piece.key} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: colours[piece.colour] }]} />
            <Text style={styles.legendText}>{piece.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** One line of the sum: a sign (− = ÷), a title with a short "made of" line, an amount. */
function SumLine({ sign, title, detail, amount, tone }) {
  const styles = useStyles(makeStyles);
  const toneStyle = tone === "good" ? styles.good : tone === "bad" ? styles.bad : null;
  return (
    <View style={styles.sumLine}>
      <Text style={[styles.sign, toneStyle]}>{sign}</Text>
      <View style={styles.sumText}>
        <Text style={[styles.sumTitle, toneStyle]}>{title}</Text>
        <Text style={styles.sumDetail}>{detail}</Text>
      </View>
      <Text style={[styles.sumAmount, toneStyle]}>{amount}</Text>
    </View>
  );
}

/**
 * Choosing where the month's money starts: money coming in (plus keep-aside, and if you like
 * what was left from earlier months) or a budget.
 */
function StartEditor({ inputs, money, onSave, onCancel }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [mode, setMode] = useState(inputs.budget ? "budget" : "income");
  const [addLeftover, setAddLeftover] = useState(inputs.addLeftover);
  const [budgetText, setBudgetText] = useState(inputs.budget ? toAmountText(inputs.budget) : "");
  const [keepText, setKeepText] = useState(inputs.keepAside > 0 ? toAmountText(inputs.keepAside) : "");
  const [error, setError] = useState("");

  async function save() {
    if (mode === "budget") {
      const result = parseBudget(budgetText);
      if (result.error) return setError(result.error);
      await onSave({ budget: result.amount, keepAside: inputs.keepAside, addLeftover });
    } else {
      const result = parseKeepAside(keepText);
      if (result.error) return setError(result.error);
      await onSave({ budget: null, keepAside: result.amount, addLeftover });
    }
  }

  const budgetMode = mode === "budget";
  // What the month starts from without a budget: what came in plus what's still coming.
  const income = moneyThisMonth({ ...inputs, budget: null, leftover: 0 });
  return (
    <View style={styles.edit}>
      <Text style={styles.label}>Start each month from</Text>
      <Segmented
        options={[
          { value: "income", label: "My income", colour: colours.accent },
          { value: "budget", label: "A budget I set", colour: colours.accent },
        ]}
        value={mode}
        onChange={(value) => {
          setMode(value);
          setError("");
        }}
      />
      <Text style={styles.label}>{budgetMode ? "Your budget for a month (optional)" : "Keep aside each month (optional)"}</Text>
      <TextInput
        key={mode}
        style={styles.input}
        value={budgetMode ? budgetText : keepText}
        onChangeText={(value) => {
          (budgetMode ? setBudgetText : setKeepText)(value);
          setError("");
        }}
        placeholder={budgetMode ? "e.g. 12000" : "0"}
        placeholderTextColor={colours.placeholder}
        keyboardType="decimal-pad"
        autoFocus
        onSubmitEditing={save}
        accessibilityLabel={budgetMode ? "Your budget for a month" : "Amount to keep aside each month"}
      />
      <Text style={styles.hint}>
        {budgetMode
          ? `Leave it empty to use your income this month instead (${short(money(income))}). Everything you spend counts against the budget.`
          : `Your income this month: ${short(money(income))}, what came in plus what’s still coming, minus what you keep aside.`}
      </Text>
      {/* Only once "Your money" knows what was left (you've told it what you have). */}
      {!budgetMode && inputs.leftoverAvailable > 0 && (
        <Pressable
          onPress={() => setAddLeftover(!addLeftover)}
          accessibilityRole="checkbox"
          aria-checked={addLeftover}
          style={styles.check}
        >
          <Ionicons
            name={addLeftover ? "checkbox" : "square-outline"}
            size={22}
            color={addLeftover ? colours.accent : colours.muted}
          />
          <View style={styles.checkText}>
            <Text style={styles.checkTitle}>Add what was left from earlier months</Text>
            <Text style={styles.hint}>
              {short(money(inputs.leftoverAvailable))}, from Your money. Then you can spend your savings too, so leave it
              off to keep them.
            </Text>
          </View>
        </Pressable>
      )}
      {error !== "" && <Text style={[styles.hint, styles.bad]}>{error}</Text>}
      <View style={styles.row}>
        <Button label="Save" onPress={save} />
        <Button label="Cancel" outline onPress={onCancel} />
      </View>
    </View>
  );
}

// --- Words ---

/** "₹2,000.00" -> "₹2,000": whole amounts read faster without ".00". */
function short(text) {
  return text.replace(/\.00$/, "");
}

/** Joins the pieces that exist with " + ". */
function joinParts(parts) {
  return parts.filter(Boolean).join(" + ");
}

/** " (Pocket money, 30 Nov)" for the recurring items behind an amount, or "". */
function namesText(items, today) {
  if (items.length === 0) return "";
  return ` (${items.map((item) => `${item.name}, ${datesText(item.dates, today)}`).join("; ")})`;
}

/** "30 Nov", or "21 Nov, 28 Nov" for a weekly payment. */
function datesText(dates, today) {
  return dates.map((date) => dayLabel(date, today).replace(/^[A-Za-z]+, /, "")).join(", ");
}

function daysText(count) {
  return `${count} ${count === 1 ? "day" : "days"}`;
}

/** "today and tomorrow", "today to 30 Nov", or "today, the last day of the month". */
function dayRange(daysLeft, today) {
  if (daysLeft === 1) return "Today, the last day of the month";
  if (daysLeft === 2) return "Today and tomorrow";
  const lastDay = monthDays(monthOf(today)).last;
  return `Today to ${dayLabel(lastDay, today).replace(/^[A-Za-z]+, /, "")}`;
}

/** The "Start from" line under the card. */
function startText(inputs, money) {
  if (inputs.budget) return `Start from: your budget of ${short(money(inputs.budget))} a month`;
  const income = short(money(moneyThisMonth({ ...inputs, budget: null, leftover: 0 })));
  const leftover = inputs.leftover > 0 ? ` + ${short(money(inputs.leftover))} left from earlier months` : "";
  if (inputs.keepAside > 0) {
    return `Start from: your income this month (${income})${leftover}, keeping ${short(money(inputs.keepAside))} aside`;
  }
  return `Start from: your income this month (${income})${leftover}`;
}

/** The bar under "Spent today", growing smoothly to how much of today's amount is spent. */
function Progress({ fraction, over }) {
  const styles = useStyles(makeStyles);
  const [width, setWidth] = useState(0);
  const filled = useSharedValue(0);
  useEffect(() => {
    filled.value = withTiming(width * fraction, { duration: 600 });
  }, [width, fraction, filled]);
  const animatedStyle = useAnimatedStyle(() => ({ width: filled.value }));
  return (
    <View style={styles.track} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <Animated.View style={[styles.fill, over && styles.fillOver, animatedStyle]} />
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  card: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    padding: space.lg,
    gap: space.sm,
  },
  label: { fontSize: 13, fontWeight: "600", color: colours.muted },
  check: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  checkText: { flex: 1, minWidth: 0, gap: 2 },
  checkTitle: { fontSize: 15, fontWeight: "600", color: colours.ink },
  big: { fontSize: 34, fontWeight: "700", color: colours.good, fontVariant: ["tabular-nums"] },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  good: { color: colours.good },
  bad: { color: colours.bad },
  todayRow: { flexDirection: "row", justifyContent: "space-between", gap: space.sm, paddingTop: space.xs },
  today: { fontSize: 15, fontWeight: "600", color: colours.ink, fontVariant: ["tabular-nums"] },
  track: { height: 10, borderRadius: radius, backgroundColor: colours.ground, overflow: "hidden" },
  fill: { height: 10, borderRadius: radius, backgroundColor: colours.good },
  fillOver: { backgroundColor: colours.bad },
  toggle: { flexDirection: "row", alignItems: "center", gap: space.xs, paddingTop: space.xs },
  link: { fontSize: 14, fontWeight: "600", color: colours.accent },
  how: { gap: space.md, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colours.line },
  barArea: { gap: space.sm },
  bar: { flexDirection: "row", height: 20, borderRadius: 6, overflow: "hidden", gap: 2 },
  piece: { minWidth: 4, overflow: "hidden" },
  spentToday: { position: "absolute", top: 0, bottom: 0, left: 0, backgroundColor: colours.barSpentToday },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: space.md, rowGap: space.xs },
  legendItem: { flexDirection: "row", alignItems: "center", gap: space.xs },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  legendText: { fontSize: 12, color: colours.muted },
  sumLine: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  sign: { width: 16, fontSize: 18, fontWeight: "700", color: colours.ink, lineHeight: 22 },
  sumText: { flex: 1, minWidth: 0 },
  sumTitle: { fontSize: 15, fontWeight: "700", color: colours.ink, lineHeight: 22 },
  sumDetail: { fontSize: 13, lineHeight: 18, color: colours.muted },
  sumAmount: { fontSize: 15, fontWeight: "700", color: colours.ink, lineHeight: 22, fontVariant: ["tabular-nums"] },
  hint: { fontSize: 13, lineHeight: 18, color: colours.muted },
  start: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingTop: space.sm },
  startText: { flex: 1, minWidth: 0, fontSize: 14, color: colours.muted },
  edit: { gap: space.sm, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colours.line },
  input: {
    fontSize: 18,
    color: colours.ink,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: radius,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  row: { flexDirection: "row", gap: space.sm },
});
