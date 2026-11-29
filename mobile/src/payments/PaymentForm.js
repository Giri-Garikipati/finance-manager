import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import DateStepper from "../components/DateStepper";
import Segmented from "../components/Segmented";
import { todayKey } from "../dates";
import { currencySymbol, DEFAULT_CURRENCY, toAmountText } from "../money";
import { colours, radius, space } from "../theme";
import { NAME_MAX, NOTE_MAX, validatePayment } from "./validatePayment";

const TYPES = [
  { value: "expense", label: "Expense", colour: colours.accent },
  { value: "income", label: "Income", colour: colours.good },
];

/**
 * The payment form. It checks what was typed (validatePayment) and, if everything is
 * right, hands the finished payment to `onSave`. Saving it is the screen's job, so the
 * same form adds a new payment (Add tab) and changes an existing one (payment/[id]).
 *
 * payment:   a saved payment to start from, when changing one; empty for a new one
 * saveLabel: the button's text; "Save expense" / "Save income" if not given
 * children:  anything to show below the button (the Delete button when changing one)
 */
export default function PaymentForm({ payment, onSave, saveLabel, children }) {
  const today = todayKey();
  const [form, setForm] = useState(() =>
    payment
      ? {
          type: payment.type,
          amount: toAmountText(payment.amount_minor), // 24950 -> "249.50"
          name: payment.name,
          date: payment.payment_date,
          note: payment.note ?? "",
          currency: payment.currency,
        }
      : { type: "expense", amount: "", name: "", date: today, note: "", currency: DEFAULT_CURRENCY }
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    // Once a field is changed, its old error message goes away.
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function save() {
    const result = validatePayment(form);
    if (result.errors) {
      setErrors(result.errors);
      return;
    }
    setSaving(true);
    try {
      await onSave(result.payment);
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
      <Segmented options={TYPES} value={form.type} onChange={(type) => update("type", type)} />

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

      <Field label="Date" error={errors.date}>
        <DateStepper value={form.date} today={today} onChange={(date) => update("date", date)} />
      </Field>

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
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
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
  button: { borderRadius: radius, paddingVertical: space.lg, alignItems: "center" },
  pressed: { opacity: 0.8 },
  buttonText: { color: "#FFFFFF", fontSize: 17, fontWeight: "700" },
});
