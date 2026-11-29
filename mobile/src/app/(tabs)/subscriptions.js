import { useFocusEffect, useRouter } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { todayKey } from "../../dates";
import { formatMoney } from "../../money";
import { listRecurring } from "../../recurring/recurringDb";
import RecurringRow from "../../recurring/RecurringRow";
import { summarise } from "../../recurring/summary";
import { radius, space, useStyles } from "../../theme";

// The Subscriptions tab: everything that repeats, what it costs a month and a year, grouped
// by kind (each one's category), plus regular income, and anything paused or cancelled.
// Tapping one opens its own screen (app/recurring/[id].js).
export default function SubscriptionsScreen() {
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const router = useRouter();
  const today = todayKey();
  const open = (item) => router.push(`/recurring/${item.id}`);
  const [recurring, setRecurring] = useState(null); // null until the first answer arrives

  useFocusEffect(
    useCallback(() => {
      listRecurring(db).then(setRecurring);
    }, [db])
  );

  const list = recurring ?? [];
  const spending = summarise(list, "expense");
  const income = summarise(list, "income");
  const paused = list.filter((item) => item.status === "paused");
  const cancelled = list.filter((item) => item.status === "cancelled");
  const nothing = recurring !== null && list.length === 0;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {nothing && (
        <View style={styles.card}>
          <Text style={styles.title}>Nothing repeats yet</Text>
          <Text style={styles.body}>
            On the Add tab, set Repeats to Weekly, Monthly or Yearly, for Netflix, rent or pocket money. The app
            then adds each payment by itself when it’s due.
          </Text>
        </View>
      )}

      {spending.map((group) => (
        <View key={group.currency} style={styles.section}>
          <View style={styles.card}>
            <Text style={styles.label}>Subscriptions and bills</Text>
            <Text style={styles.big}>{formatMoney(group.monthly, group.currency)} a month</Text>
            <Text style={styles.body}>
              {formatMoney(group.yearly, group.currency)} a year · {group.count} active
            </Text>
          </View>
          {group.kinds.map((kind) => (
            <Group
              key={kind.kind}
              title={kind.kind}
              total={`${formatMoney(kind.monthly, group.currency)} a month`}
              items={kind.items}
              today={today}
              onOpen={open}
            />
          ))}
        </View>
      ))}

      {income.map((group) => (
        <Group
          key={`income-${group.currency}`}
          title="Coming in regularly"
          total={`+${formatMoney(group.monthly, group.currency)} a month`}
          items={group.kinds.flatMap((kind) => kind.items)}
          today={today}
          onOpen={open}
        />
      ))}

      {paused.length > 0 && <Group title="Paused" items={paused} today={today} onOpen={open} />}
      {cancelled.length > 0 && <Group title="Cancelled" items={cancelled} today={today} onOpen={open} />}
    </ScrollView>
  );
}

/** A heading with a total on the right, and a card of recurring payments under it. */
function Group({ title, total, items, today, onOpen }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.group}>
      <View style={styles.groupHeader}>
        <Text style={styles.groupTitle}>{title}</Text>
        {total && <Text style={styles.groupTotal}>{total}</Text>}
      </View>
      <View style={styles.groupCard}>
        {items.map((item, index) => (
          <View key={item.id} style={index > 0 && styles.divider}>
            <RecurringRow item={item} today={today} onPress={() => onOpen(item)} />
          </View>
        ))}
      </View>
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xl * 2 },
  section: { gap: space.lg },
  card: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    padding: space.lg,
    gap: space.xs,
  },
  title: { fontSize: 18, fontWeight: "700", color: colours.ink },
  label: { fontSize: 13, fontWeight: "600", color: colours.muted },
  big: { fontSize: 26, fontWeight: "700", color: colours.ink, fontVariant: ["tabular-nums"] },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  group: { gap: space.xs },
  groupHeader: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: space.xs },
  groupTitle: { fontSize: 13, fontWeight: "700", color: colours.muted },
  groupTotal: { fontSize: 13, fontWeight: "600", color: colours.muted, fontVariant: ["tabular-nums"] },
  groupCard: {
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    overflow: "hidden",
    backgroundColor: colours.surface,
  },
  divider: { borderTopWidth: 1, borderTopColor: colours.line },
});
