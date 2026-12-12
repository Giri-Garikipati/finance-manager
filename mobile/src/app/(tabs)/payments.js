import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import CategoryPicker from "../../categories/CategoryPicker";
import { categoryLabel } from "../../categories/tree";
import FilterChip from "../../components/FilterChip";
import ListPicker from "../../components/ListPicker";
import MonthPicker from "../../components/MonthPicker";
import { dayLabel, monthLabel, monthOf, todayKey } from "../../dates";
import { listMethods } from "../../methods/methodsDb";
import { DEFAULT_CURRENCY, formatMoney } from "../../money";
import { owedPaymentIds } from "../../owed/owedDb";
import { groupByDay, totals } from "../../payments/history";
import PaymentRow from "../../payments/PaymentRow";
import { listPayments, NO_METHOD, NO_TAGS, paymentMonthRange, UNCATEGORISED } from "../../payments/paymentsDb";
import { listTags } from "../../tags/tagsDb";
import { radius, space, useColours, useStyles } from "../../theme";

// The Payments tab: one month of payments, grouped by day, with totals, a search box and
// filters for category, payment method and tag.
export default function PaymentsScreen() {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const router = useRouter();
  const today = todayKey();
  const thisMonth = monthOf(today);
  const [month, setMonth] = useState(thisMonth);
  const [owedIds, setOwedIds] = useState(new Set()); // payments for someone not paid back yet
  const [range, setRange] = useState(null); // the months of the first and last payment
  const [search, setSearch] = useState("");
  // null for all categories, or { id, label }; id is UNCATEGORISED for payments without one.
  const [category, setCategory] = useState(null);
  const [pickingCategory, setPickingCategory] = useState(false);
  // null for all payment methods, or { id, label }; id is NO_METHOD for payments without one.
  const [method, setMethod] = useState(null);
  const [methodChoices, setMethodChoices] = useState(null); // the methods, while their list is open
  // null for all tags, or { id, label }; id is NO_TAGS for payments without any.
  const [tag, setTag] = useState(null);
  const [tagChoices, setTagChoices] = useState(null); // the tags, while their list is open
  const [payments, setPayments] = useState(null); // null until the first answer arrives

  // Opened from the dashboard's "See these payments": start with that month and category.
  // (`at` changes on every tap, so tapping the same category again applies it again.)
  const params = useLocalSearchParams();
  useEffect(() => {
    if (!params.at) return;
    if (params.month) setMonth(params.month);
    if (params.categoryId) {
      const id = params.categoryId === UNCATEGORISED ? UNCATEGORISED : Number(params.categoryId);
      setCategory({ id, label: params.categoryLabel ?? "" });
    }
    setSearch("");
    setMethod(null);
    setTag(null);
  }, [params.at]);

  // Ask the database whenever this tab comes into view (for example, back from changing a
  // payment) and whenever the month, search or a filter changes. If you type quickly, an
  // older answer that arrives late is ignored ("current" becomes false when a newer ask starts).
  useFocusEffect(
    useCallback(() => {
      let current = true;
      Promise.all([
        listPayments(db, {
          month,
          search,
          categoryId: category ? category.id : null,
          methodId: method ? method.id : null,
          tagId: tag ? tag.id : null,
        }),
        owedPaymentIds(db), // payments for someone that aren't paid back yet
        paymentMonthRange(db), // which months the month picker offers
      ]).then(([rows, owed, months]) => {
        if (current) {
          setPayments(rows);
          setOwedIds(owed);
          setRange(months);
        }
      });
      return () => {
        current = false;
      };
    }, [db, month, search, category, method, tag])
  );

  function pickCategory(choice) {
    setCategory(choice);
    setPickingCategory(false);
  }

  async function openMethods() {
    setMethodChoices(await listMethods(db));
  }

  function pickMethod(choice) {
    setMethod(choice);
    setMethodChoices(null);
  }

  async function openTags() {
    setTagChoices(await listTags(db));
  }

  function pickTag(choice) {
    setTag(choice);
    setTagChoices(null);
  }

  const list = payments ?? [];
  const searching = search.trim() !== "";
  // With no payments there are no totals; show 0 in the usual currency instead.
  const monthTotals = list.length > 0 ? totals(list) : [{ currency: DEFAULT_CURRENCY, spent: 0, received: 0 }];
  // Says which filters the totals follow, like: matching “swig” · in Food & dining · by UPI
  const filters = [
    searching && `matching “${search.trim()}”`,
    category && `in ${category.label}`,
    method && (method.id === NO_METHOD ? "with no payment method" : `by ${method.label}`),
    tag && (tag.id === NO_TAGS ? "with no tags" : `tagged #${tag.label}`),
  ].filter(Boolean);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <MonthPicker
        month={month}
        thisMonth={thisMonth}
        min={range && range.first < thisMonth ? range.first : thisMonth}
        max={range && range.last > thisMonth ? range.last : thisMonth}
        onChange={setMonth}
      />

      <View style={styles.card}>
        {monthTotals.map((total) => (
          <View key={total.currency} style={styles.totalsRow}>
            <View style={styles.total}>
              <Text style={styles.totalLabel}>Spent</Text>
              <Text style={styles.totalValue}>{formatMoney(total.spent, total.currency)}</Text>
            </View>
            <View style={styles.total}>
              <Text style={styles.totalLabel}>Received</Text>
              <Text style={[styles.totalValue, styles.income]}>{formatMoney(total.received, total.currency)}</Text>
            </View>
          </View>
        ))}
        {filters.length > 0 && <Text style={styles.hint}>Only payments {filters.join(" · ")}</Text>}
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search" size={18} color={colours.muted} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search name or note"
          placeholderTextColor={colours.placeholder}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search payments"
        />
        {search !== "" && (
          <Pressable onPress={() => setSearch("")} accessibilityRole="button" accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={20} color={colours.muted} />
          </Pressable>
        )}
      </View>

      <View style={styles.filterRow}>
        <FilterChip
          label={category ? category.label : "Category"}
          active={!!category}
          onPress={() => setPickingCategory(true)}
          onClear={() => setCategory(null)}
        />
        <FilterChip
          label={method ? method.label : "Method"}
          active={!!method}
          onPress={openMethods}
          onClear={() => setMethod(null)}
        />
        <FilterChip
          label={tag ? (tag.id === NO_TAGS ? "No tags" : `#${tag.label}`) : "Tag"}
          active={!!tag}
          onPress={openTags}
          onClear={() => setTag(null)}
        />
      </View>
      <ListPicker
        visible={tagChoices !== null}
        title="Show payments tagged"
        options={[
          { key: "all", label: "All tags", selected: !tag, onPress: () => pickTag(null) },
          { key: "none", label: "No tags", selected: tag?.id === NO_TAGS, onPress: () => pickTag({ id: NO_TAGS, label: "" }) },
          ...(tagChoices ?? []).map((choice) => ({
            key: String(choice.id),
            label: `#${choice.name}`,
            selected: tag?.id === choice.id,
            onPress: () => pickTag({ id: choice.id, label: choice.name }),
          })),
        ]}
        onClose={() => setTagChoices(null)}
      />
      <ListPicker
        visible={methodChoices !== null}
        title="Show payments made by"
        options={[
          { key: "all", label: "All payment methods", selected: !method, onPress: () => pickMethod(null) },
          {
            key: "none",
            label: "No payment method",
            selected: method?.id === NO_METHOD,
            onPress: () => pickMethod({ id: NO_METHOD, label: "No method" }),
          },
          ...(methodChoices ?? []).map((choice) => ({
            key: String(choice.id),
            label: choice.name,
            selected: method?.id === choice.id,
            onPress: () => pickMethod({ id: choice.id, label: choice.name }),
          })),
        ]}
        onClose={() => setMethodChoices(null)}
      />
      <CategoryPicker
        visible={pickingCategory}
        title="Show payments in"
        types={["expense", "income"]}
        selectedId={category?.id}
        extraChoices={[
          { key: "all", label: "All categories", selected: !category, onPress: () => pickCategory(null) },
          {
            key: "none",
            label: "Uncategorised",
            selected: category?.id === UNCATEGORISED,
            onPress: () => pickCategory({ id: UNCATEGORISED, label: "Uncategorised" }),
          },
        ]}
        onPick={(picked) => pickCategory({ id: picked.id, label: categoryLabel(picked) })}
        onClose={() => setPickingCategory(false)}
      />

      {payments !== null && list.length === 0 && (
        <View style={styles.card}>
          <Text style={styles.empty}>
            {filters.length > 0
              ? `No payments ${filters.join(" · ")} in ${monthLabel(month)}.`
              : `No payments in ${monthLabel(month)}.`}
          </Text>
          {filters.length === 0 && <Text style={styles.hint}>Payments you add on the Add tab appear here.</Text>}
        </View>
      )}

      {groupByDay(list).map((day) => (
        // Animated views fade in and out, and slide into place when a row above them
        // disappears (LinearTransition), instead of jumping.
        <Animated.View key={day.date} style={styles.day} entering={FadeIn} exiting={FadeOut} layout={LinearTransition}>
          <View style={styles.dayHeader}>
            <Text style={styles.dayLabel}>{dayLabel(day.date, today)}</Text>
            <Text style={styles.daySpent}>{spentText(day.payments)}</Text>
          </View>
          <View style={styles.dayCard}>
            {day.payments.map((payment, index) => (
              <Animated.View
                key={payment.id}
                entering={FadeIn}
                exiting={FadeOut}
                layout={LinearTransition}
                style={index > 0 && styles.divider}
              >
                <PaymentRow
                  payment={payment}
                  owed={owedIds.has(payment.id)}
                  onPress={() => router.push(`/payment/${payment.id}`)}
                />
              </Animated.View>
            ))}
          </View>
        </Animated.View>
      ))}
    </ScrollView>
  );
}

/** What a day's heading shows on the right: what was spent, like "₹409.50" (empty if nothing). */
function spentText(payments) {
  return totals(payments)
    .filter((total) => total.spent > 0)
    .map((total) => formatMoney(total.spent, total.currency))
    .join(" + ");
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
    gap: space.sm,
  },
  totalsRow: { flexDirection: "row", gap: space.lg },
  total: { flex: 1, gap: 2 },
  totalLabel: { fontSize: 13, fontWeight: "600", color: colours.muted },
  totalValue: { fontSize: 20, fontWeight: "700", color: colours.ink, fontVariant: ["tabular-nums"] },
  income: { color: colours.good },
  hint: { fontSize: 13, color: colours.muted },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    paddingHorizontal: space.md,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 16, color: colours.ink, paddingVertical: space.md },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  empty: { fontSize: 16, fontWeight: "600", color: colours.ink },
  day: { gap: space.xs },
  dayHeader: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: space.xs },
  dayLabel: { fontSize: 13, fontWeight: "700", color: colours.muted },
  daySpent: { fontSize: 13, fontWeight: "600", color: colours.muted, fontVariant: ["tabular-nums"] },
  dayCard: {
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    overflow: "hidden",
    backgroundColor: colours.surface,
  },
  divider: { borderTopWidth: 1, borderTopColor: colours.line },
});
