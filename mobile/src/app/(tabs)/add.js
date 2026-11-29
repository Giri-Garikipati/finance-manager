import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { View } from "react-native";
import Toast from "../../components/Toast";
import { formatMoney } from "../../money";
import PaymentForm from "../../payments/PaymentForm";
import { addPayment } from "../../payments/paymentsDb";

// The Add tab: the payment form, plus a "Saved" banner after each payment.
export default function AddScreen() {
  const db = useSQLiteContext();
  // Changing the form's "key" makes React start a fresh, empty form.
  const [formKey, setFormKey] = useState(0);
  const [toast, setToast] = useState(null);

  // Hide the banner 2.5 seconds after it appears.
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  async function save(payment) {
    try {
      await addPayment(db, payment);
      const amount = formatMoney(payment.amount_minor, payment.currency);
      setToast({ id: Date.now(), tone: "good", message: `Saved ${amount} · ${payment.name}` });
      setFormKey((key) => key + 1);
    } catch (error) {
      console.error(error);
      setToast({ id: Date.now(), tone: "bad", message: "Couldn't save it. Please try again." });
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <PaymentForm key={formKey} onSave={save} />
      {toast && <Toast key={toast.id} message={toast.message} tone={toast.tone} />}
    </View>
  );
}
