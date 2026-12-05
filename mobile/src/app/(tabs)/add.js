import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { View } from "react-native";
import Toast from "../../components/Toast";
import { todayKey } from "../../dates";
import { formatMoney } from "../../money";
import PaymentForm from "../../payments/PaymentForm";
import { addPayment } from "../../payments/paymentsDb";
import { rebookQuietly } from "../../notifications/rebook";
import { addRecurring } from "../../recurring/recurringDb";

// The Add tab: the payment form, plus a "Saved" banner after each payment.
export default function AddScreen() {
  const db = useSQLiteContext();
  // Changing the form's "key" makes React start a fresh, empty form.
  const [formKey, setFormKey] = useState(0);
  const [toast, setToast] = useState(null);

  // Hide the banner 3 seconds after it appears.
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  // `frequency` is null for a one-off payment, or "weekly", "monthly" or "yearly".
  async function save(payment, frequency) {
    try {
      const amount = formatMoney(payment.amount_minor, payment.currency);
      let message;
      if (frequency) {
        // A recurring payment: save the template, and add the payments due so far.
        const { added } = await addRecurring(
          db,
          { ...payment, frequency, start_date: payment.payment_date, end_date: null },
          todayKey()
        );
        rebookQuietly(db); // its notifications
        message = `Saved ${payment.name} · ${amount} ${frequency}`;
        if (added > 1) message += ` · ${added} payments added so far`;
      } else {
        await addPayment(db, payment);
        message = `Saved ${amount} · ${payment.name}`;
        if (payment.person) {
          // Paid for someone else (or paid back by them): book its reminders.
          message += payment.type === "expense" ? `, for ${payment.person}` : `, from ${payment.person}`;
          rebookQuietly(db);
        }
      }
      setToast({ id: Date.now(), tone: "good", message });
      setFormKey((key) => key + 1);
    } catch (error) {
      console.error(error);
      setToast({ id: Date.now(), tone: "bad", message: "Couldn't save it. Please try again." });
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <PaymentForm key={formKey} onSave={save} allowRepeat />
      {toast && <Toast key={toast.id} message={toast.message} tone={toast.tone} />}
    </View>
  );
}
