import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import Button from "../components/Button";
import { currencySymbol } from "../money";
import { radius, space, useColours, useStyles } from "../theme";
import { parseBalance } from "./yourMoney";

/**
 * "How much money do you have right now?": one amount box, used to set Your money the first
 * time and to correct it later. onSave(amount in paise) saves it as a balance check.
 */
export default function BalanceEditor({ currency, first, onSave, onCancel }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    const result = parseBalance(text);
    if (result.error) return setError(result.error);
    setSaving(true);
    try {
      await onSave(result.amount);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Animated.View entering={FadeIn.duration(200)} style={styles.editor}>
      <Text style={styles.label}>{first ? "How much money do you have right now?" : "How much do you really have right now?"}</Text>
      <Text style={styles.hint}>
        Add up your bank accounts, cash and wallets, like 21,000 in the bank + 1,500 cash + 900 in a wallet = 23,400.
      </Text>
      <View style={styles.amountBox}>
        <Text style={styles.symbol}>{currencySymbol(currency)}</Text>
        <TextInput
          style={styles.amountInput}
          value={text}
          onChangeText={(value) => {
            setText(value);
            setError("");
          }}
          placeholder="23,400"
          placeholderTextColor={colours.placeholder}
          keyboardType="numbers-and-punctuation" // digits, plus a minus sign for an overdrawn account
          maxLength={16}
          autoFocus
          onSubmitEditing={save}
          accessibilityLabel="Money you have now"
        />
      </View>
      {error !== "" && <Text style={styles.error}>{error}</Text>}
      <View style={styles.buttons}>
        <Button label={saving ? "Saving…" : "Save"} onPress={save} disabled={saving} />
        <Button label="Cancel" outline onPress={onCancel} />
      </View>
    </Animated.View>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  editor: { gap: space.sm },
  label: { fontSize: 15, fontWeight: "600", color: colours.ink },
  hint: { fontSize: 13, lineHeight: 18, color: colours.muted },
  amountBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: radius,
    paddingLeft: space.md,
  },
  symbol: { fontSize: 22, fontWeight: "700", color: colours.muted },
  amountInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 22,
    fontWeight: "700",
    color: colours.ink,
    paddingHorizontal: space.sm,
    paddingVertical: space.sm,
    fontVariant: ["tabular-nums"],
  },
  error: { fontSize: 13, color: colours.bad },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
