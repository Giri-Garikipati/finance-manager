import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { listCategories } from "../categories/categoriesDb";
import CategoryChips from "../categories/CategoryChips";
import CategoryPicker from "../categories/CategoryPicker";
import { categoryLabel } from "../categories/tree";
import ChoiceChips from "../components/ChoiceChips";
import DateStepper from "../components/DateStepper";
import TimeField from "../components/TimeField";
import MonthSwitcher from "../components/MonthSwitcher";
import Segmented from "../components/Segmented";
import { monthDays, monthOf, nowTime, todayKey } from "../dates";
import { listMethods } from "../methods/methodsDb";
import ForSomeoneField from "../owed/ForSomeoneField";
import { currencySymbol, DEFAULT_CURRENCY, toAmountText } from "../money";
import { checkEndDate, validateRecurring } from "../recurring/validateRecurring";
import { cleanTagName, TAG_NAME_MAX, TAGS_PER_PAYMENT_MAX } from "../tags/tagRules";
import { listTags } from "../tags/tagsDb";
import { radius, space, useColours, useStyles } from "../theme";
import { NAME_MAX, NOTE_MAX, validatePayment } from "./validatePayment";

const TYPES = [
  { value: "expense", label: "Expense", colour: "accent" },
  { value: "income", label: "Income", colour: "good" },
];

// "Once" is a normal payment; the others set up a recurring payment.
const REPEATS = [
  { value: "once", label: "Once", colour: "muted" },
  { value: "weekly", label: "Weekly", colour: "accent" },
  { value: "monthly", label: "Monthly", colour: "accent" },
  { value: "yearly", label: "Yearly", colour: "accent" },
];
const REPEAT_UNITS = { weekly: "week", monthly: "month", yearly: "year" };

// When changing a recurring payment: does it go on for ever, or stop after a month?
const ENDS = [
  { value: "never", label: "No end", colour: "muted" },
  { value: "month", label: "Ends in a month", colour: "accent" },
];

/**
 * The payment form. It checks what was typed (validatePayment) and, if everything is
 * right, hands the finished payment to `onSave`. Saving it is the screen's job, so the
 * same form adds a new payment (Add tab) and changes an existing one (payment/[id]).
 *
 * payment:     a saved payment to start from, when changing one; empty for a new one
 * recurring:   a saved recurring payment, when changing one. The form then has no
 *              expense/income switch, no tags and no date; instead it asks when it ends.
 * saveLabel:   the button's text; "Save expense" / "Save income" if not given
 * allowRepeat: shows "Repeats: Once / Weekly / Monthly / Yearly" (only when adding)
 * header:      anything to show above the form (a recurring payment's summary)
 * children:    anything to show below the button (the Delete button when changing one)
 *
 * onSave is called with (payment, frequency, endDate): frequency is null for a one-off
 * payment; endDate is only used when changing a recurring payment (null: no end).
 */
export default function PaymentForm({
  payment,
  recurring,
  onSave,
  saveLabel,
  allowRepeat = false,
  header,
  children,
}) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const today = todayKey();
  const [repeat, setRepeat] = useState("once"); // "once", "weekly", "monthly" or "yearly"
  // For a recurring payment: the month of its last payment ("2027-03"), or null for no end.
  const [endMonth, setEndMonth] = useState(recurring?.end_date ? monthOf(recurring.end_date) : null);
  const source = payment ?? recurring; // what we're changing, if anything
  const [form, setForm] = useState(() =>
    source
      ? {
          type: source.type,
          amount: toAmountText(source.amount_minor), // 24950 -> "249.50"
          name: source.name,
          date: payment ? payment.payment_date : recurring.start_date,
          time: payment ? payment.payment_time : null,
          note: source.note ?? "",
          currency: source.currency,
          category: source.category_id
            ? {
                id: source.category_id,
                name: source.category_name,
                type: source.category_type,
                parent_name: source.category_parent_name,
              }
            : null,
          methodId: source.payment_method_id,
          tags: payment?.tags ?? [],
          // Paid for someone else (or paid back by them): see ForSomeoneField.
          forSomeone: payment?.person_id != null,
          person: payment?.person_name ?? null,
          remindOn: payment?.remind_on ?? null,
        }
      : {
          type: "expense",
          amount: "",
          name: "",
          date: today,
          time: null, // not picked: the time when you save
          note: "",
          currency: DEFAULT_CURRENCY,
          category: null,
          methodId: null,
          tags: [],
          forSomeone: false,
          person: null,
          remindOn: null,
        }
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [pickingCategory, setPickingCategory] = useState(false);
  const [methods, setMethods] = useState([]);
  const [categories, setCategories] = useState([]); // every category, for the chips
  const [knownTags, setKnownTags] = useState([]); // every tag already used, to tap on
  const [newTag, setNewTag] = useState(""); // what's typed in the "new tag" box

  // Read the payment methods and tags each time the screen comes into view, so ones just
  // changed in Settings are there.
  useFocusEffect(
    useCallback(() => {
      listMethods(db).then(setMethods);
      listCategories(db).then(setCategories);
      listTags(db).then(setKnownTags);
    }, [db])
  );

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    // Once a field is changed, its old error message goes away.
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  // Switching between expense and income clears a category that no longer fits
  // (an expense can't be in Income).
  function changeType(type) {
    setForm((current) => ({
      ...current,
      type,
      category: current.category && current.category.type !== type ? null : current.category,
    }));
    setErrors((current) => ({ ...current, type: undefined, category: undefined }));
  }

  function pickCategory(category) {
    update("category", category);
    setPickingCategory(false);
  }

  function showTagError(message) {
    setErrors((current) => ({ ...current, tags: message }));
  }

  // Tapping a tag chip adds the tag to this payment, or takes it off again.
  function toggleTag(name) {
    if (form.tags.includes(name)) {
      update("tags", form.tags.filter((tag) => tag !== name));
    } else if (form.tags.length >= TAGS_PER_PAYMENT_MAX) {
      showTagError(`Use at most ${TAGS_PER_PAYMENT_MAX} tags.`);
    } else {
      update("tags", [...form.tags, name]);
    }
  }

  // Adds what's typed in the "new tag" box, cleaned up ("Goa Trip " -> "goa trip").
  function addTypedTag() {
    const result = cleanTagName(newTag);
    if (result.error) return showTagError(result.error);
    setNewTag("");
    if (!form.tags.includes(result.name)) toggleTag(result.name);
  }

  async function save() {
    // A tag typed but not added yet still counts, so it isn't lost. A repeating payment
    // has no tags (they aren't kept on recurring payments yet).
    const repeating = repeat !== "once" || recurring;
    const tags = repeating ? [] : newTag.trim() === "" ? form.tags : [...form.tags, newTag];
    // A one-off payment's time: the one picked or, for a new payment, the time right now.
    // Repeating payments have no time: each one is added on its day.
    const time = repeating ? null : (form.time ?? (payment ? null : nowTime()));
    // Repeating payments are always your own.
    const result = validatePayment({ ...form, time, tags, forSomeone: repeating ? false : form.forSomeone });
    const schedule = repeat === "once" ? {} : validateRecurring({ frequency: repeat, startDate: form.date }, today);
    const allErrors = { ...result.errors, ...schedule.errors };
    // A recurring payment's last payment: the last day of the chosen month.
    const endDate = recurring && endMonth ? monthDays(endMonth).last : null;
    const endError = recurring ? checkEndDate(endDate, recurring.start_date) : null;
    if (endError) allErrors.endDate = endError;
    if (Object.keys(allErrors).length > 0) {
      setErrors(allErrors);
      return;
    }
    setSaving(true);
    try {
      // The screen gets the payment, how often it repeats (null for a one-off) and, when
      // changing a recurring payment, its end date.
      await onSave(result.payment, repeat === "once" ? null : repeat, endDate);
    } finally {
      setSaving(false);
    }
  }

  const buttonColour = form.type === "income" ? colours.good : colours.accent;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled" // a tap on Save works even while the keyboard is open
    >
      {header}

      {/* A recurring payment's type can't change: cancel it and set up a new one. */}
      {!recurring && <Segmented options={TYPES} value={form.type} onChange={changeType} />}

      <Field label="Amount" error={errors.amount}>
        <View style={[styles.box, styles.amountRow]}>
          <Text style={styles.symbol}>{currencySymbol(form.currency)}</Text>
          <TextInput
            style={[styles.input, styles.amount]}
            value={form.amount}
            onChangeText={(text) => update("amount", text)}
            placeholder="0.00"
            placeholderTextColor={colours.line}
            keyboardType="decimal-pad" // the number keypad on a phone
            maxLength={16}
            accessibilityLabel="Amount"
          />
        </View>
      </Field>

      <Field label="What was it?" error={errors.name}>
        <TextInput
          style={[styles.box, styles.input]}
          value={form.name}
          onChangeText={(text) => update("name", text)}
          placeholder="e.g. Swiggy order"
          placeholderTextColor={colours.placeholder}
          maxLength={NAME_MAX}
          accessibilityLabel="What was it?"
        />
      </Field>

      {/* Paid for someone else: only for one-off payments. Right under
          the name, so it's on screen without scrolling. */}
      {repeat === "once" && !recurring && (
        <ForSomeoneField
          type={form.type}
          today={today}
          value={{ forSomeone: form.forSomeone, person: form.person, remindOn: form.remindOn }}
          error={errors.person}
          onChange={(changes) => {
            setForm((current) => ({ ...current, ...changes }));
            setErrors((current) => ({ ...current, person: undefined }));
          }}
        />
      )}

      <Field label={`Category: ${categoryLabel(form.category)}`} error={errors.category}>
        {/* Every category as a chip, like the laptop design; the list with search is a tap away. */}
        <CategoryChips
          categories={categories}
          type={form.type}
          selected={form.category}
          onPick={(category) => update("category", category)}
          onSearch={() => setPickingCategory(true)}
        />
        <CategoryPicker
          visible={pickingCategory}
          title={form.type === "income" ? "Income category" : "Spending category"}
          types={[form.type]}
          selectedId={form.category?.id}
          extraChoices={[
            { key: "none", label: "No category (Uncategorised)", selected: !form.category, onPress: () => pickCategory(null) },
          ]}
          onPick={pickCategory}
          onClose={() => setPickingCategory(false)}
        />
      </Field>

      <Field label="Payment method (optional)">
        {methods.length > 0 ? (
          <ChoiceChips
            options={methods.map((method) => ({ id: method.id, label: method.name }))}
            selectedIds={form.methodId ? [form.methodId] : []}
            // Tapping the picked method again unpicks it.
            onToggle={(id) => update("methodId", form.methodId === id ? null : id)}
          />
        ) : (
          <Text style={styles.label}>No payment methods yet. Add them in Settings.</Text>
        )}
      </Field>

      {/* Tags aren't kept on repeating payments yet, so the field hides while repeating. */}
      {repeat === "once" && !recurring && (
        <Field label="Tags (optional)" error={errors.tags}>
          {/* The tags already used, plus new ones added to this payment. */}
          <ChoiceChips
            options={[...new Set([...knownTags.map((tag) => tag.name), ...form.tags])].map((name) => ({
              id: name,
              label: name,
            }))}
            selectedIds={form.tags}
            onToggle={toggleTag}
          />
          <View style={[styles.box, styles.tagRow]}>
            <TextInput
              style={[styles.input, styles.tagInput]}
              value={newTag}
              onChangeText={(text) => {
                setNewTag(text);
                setErrors((current) => ({ ...current, tags: undefined }));
              }}
              placeholder="New tag, e.g. friends"
              placeholderTextColor={colours.placeholder}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={TAG_NAME_MAX}
              onSubmitEditing={addTypedTag}
              returnKeyType="done"
              accessibilityLabel="New tag"
            />
            <Pressable onPress={addTypedTag} style={styles.tagAdd} accessibilityRole="button" accessibilityLabel="Add tag">
              <Ionicons name="add" size={18} color={colours.accent} />
              <Text style={styles.tagAddText}>Add</Text>
            </Pressable>
          </View>
        </Field>
      )}

      {allowRepeat && (
        <Field label="Repeats" error={errors.frequency}>
          <Segmented
            options={REPEATS}
            value={repeat}
            onChange={(value) => {
              setRepeat(value);
              setErrors((current) => ({ ...current, frequency: undefined, date: undefined }));
            }}
          />
          {repeat !== "once" && (
            <Text style={styles.label}>
              Then every {REPEAT_UNITS[repeat]}. Due payments are added by themselves. You’ll find it on the
              Subscriptions tab.
            </Text>
          )}
        </Field>
      )}

      {recurring ? (
        // When a recurring payment ends: never, or after its payment in a chosen month.
        <Field label="Ends" error={errors.endDate}>
          <Segmented
            options={ENDS}
            value={endMonth ? "month" : "never"}
            onChange={(value) => {
              setEndMonth(value === "never" ? null : monthOf(recurring.next_due_date));
              setErrors((current) => ({ ...current, endDate: undefined }));
            }}
          />
          {endMonth && (
            <>
              <Text style={styles.label}>Last payment in</Text>
              <View style={styles.box}>
                <MonthSwitcher
                  month={endMonth}
                  thisMonth={monthOf(today)}
                  onChange={(month) => {
                    setEndMonth(month);
                    setErrors((current) => ({ ...current, endDate: undefined }));
                  }}
                />
              </View>
            </>
          )}
        </Field>
      ) : (
        <Field label={repeat === "once" ? "Date and time" : "First payment on"} error={errors.date ?? errors.time}>
          <View style={styles.dateRow}>
            <View style={styles.dateStepper}>
              <DateStepper value={form.date} today={today} onChange={(date) => update("date", date)} />
            </View>
            {repeat === "once" && <TimeField value={form.time} now={!payment} onChange={(time) => update("time", time)} />}
          </View>
        </Field>
      )}

      <Field label="Note (optional)" error={errors.note}>
        <TextInput
          style={[styles.box, styles.input, styles.note]}
          value={form.note}
          onChangeText={(text) => update("note", text)}
          placeholder="Anything to remember about it"
          placeholderTextColor={colours.placeholder}
          maxLength={NOTE_MAX}
          multiline
          accessibilityLabel="Note"
        />
      </Field>

      <Pressable
        style={({ pressed }) => [styles.button, { backgroundColor: buttonColour }, (pressed || saving) && styles.pressed]}
        onPress={save}
        disabled={saving}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>{saving ? "Saving…" : (saveLabel ?? `Save ${form.type}`)}</Text>
      </Pressable>

      {children}
    </ScrollView>
  );
}

/** A label above a field, and the error message below it when there is one. */
function Field({ label, error, children }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xl * 2 },
  field: { gap: space.xs },
  label: { fontSize: 13, fontWeight: "600", color: colours.muted },
  error: { fontSize: 13, color: colours.bad },
  box: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
  },
  input: { fontSize: 16, color: colours.ink, paddingHorizontal: space.md, paddingVertical: space.md },
  amountRow: { flexDirection: "row", alignItems: "center", paddingLeft: space.md },
  symbol: { fontSize: 32, fontWeight: "700", color: colours.muted },
  // minWidth 0 lets the box shrink to fit; in a browser a text box is about 20 letters
  // wide by default, which at this font size is wider than a phone screen.
  amount: { flex: 1, minWidth: 0, fontSize: 36, fontWeight: "700", fontVariant: ["tabular-nums"] },
  note: { minHeight: 80, textAlignVertical: "top" },
  tagRow: { flexDirection: "row", alignItems: "center", marginTop: space.xs },
  tagInput: { flex: 1, minWidth: 0 },
  tagAdd: { flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: space.md, paddingVertical: space.md },
  tagAddText: { fontSize: 15, fontWeight: "600", color: colours.accent },
  button: { borderRadius: radius, paddingVertical: space.lg, alignItems: "center" },
  pressed: { opacity: 0.8 },
  buttonText: { color: colours.onAccent, fontSize: 17, fontWeight: "700" },
  dateRow: { flexDirection: "row", gap: space.sm },
  dateStepper: { flex: 1, minWidth: 0 },
});
