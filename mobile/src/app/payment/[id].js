import { useLocalSearchParams, useRouter } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Button from "../../components/Button";
import Toast from "../../components/Toast";
import PaymentForm from "../../payments/PaymentForm";
import { deletePayment, getPayment, updatePayment } from "../../payments/paymentsDb";
import { colours, radius, space } from "../../theme";

// Change or delete one payment. The file name "[id].js" means this screen opens for any
// payment's number: tapping payment 57 in the history opens "/payment/57", and `id` is "57".
export default function ChangePaymentScreen() {
  const { id } = useLocalSearchParams();
  const db = useSQLiteContext();
  const router = useRouter();
  const [payment, setPayment] = useState(undefined); // undefined while loading, null if it doesn't exist
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [problem, setProblem] = useState(null);

  useEffect(() => {
    getPayment(db, Number(id)).then(setPayment);
  }, [db, id]);

  // Hide a problem message after 4 seconds.
  useEffect(() => {
    if (!problem) return;
    const timer = setTimeout(() => setProblem(null), 4000);
    return () => clearTimeout(timer);
  }, [problem]);

  // Back to the history. If this screen was opened directly (say, by reloading the
  // preview), there's nothing to go back to, so open the Payments tab instead.
  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/payments");
  }

  async function save(changes) {
    try {
      await updatePayment(db, payment.id, changes);
      goBack();
    } catch (error) {
      console.error(error);
      setProblem({ id: Date.now(), message: "Couldn't save the changes. Please try again." });
    }
  }

  async function remove() {
    try {
      await deletePayment(db, payment.id);
      goBack();
    } catch (error) {
      console.error(error);
      setProblem({ id: Date.now(), message: "Couldn't delete it. Please try again." });
    }
  }

  if (payment === undefined) {
    return <View style={styles.screen} />;
  }

  if (payment === null) {
    return (
      <View style={[styles.screen, styles.padded]}>
        <View style={styles.card}>
          <Text style={styles.title}>This payment doesn’t exist any more</Text>
          <Text style={styles.body}>It may have been deleted.</Text>
          <View style={styles.row}>
            <Button label="Back to payments" onPress={goBack} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <PaymentForm payment={payment} onSave={save} saveLabel="Save changes">
        <View style={styles.card}>
          {confirmingDelete ? (
            <>
              <Text style={styles.body}>Delete “{payment.name}”? This can’t be undone.</Text>
              <View style={styles.row}>
                <Button label="Delete" colour={colours.bad} onPress={remove} />
                <Button label="Keep it" outline onPress={() => setConfirmingDelete(false)} />
              </View>
            </>
          ) : (
            <View style={styles.row}>
              <Button label="Delete payment" outline onPress={() => setConfirmingDelete(true)} />
            </View>
          )}
        </View>
      </PaymentForm>
      {problem && <Toast key={problem.id} message={problem.message} tone="bad" />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  padded: { padding: space.lg },
  card: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    padding: space.lg,
    gap: space.md,
  },
  title: { fontSize: 18, fontWeight: "700", color: colours.ink },
  body: { fontSize: 15, lineHeight: 22, color: colours.muted },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
