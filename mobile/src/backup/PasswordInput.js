import { StyleSheet, TextInput } from "react-native";
import { radius, space, useColours, useStyles } from "../theme";

/**
 * A text box for a backup password: the letters are hidden (unless `show` is on), and the
 * phone doesn't correct, capitalise or offer to remember what you type.
 */
export default function PasswordInput({ value, onChangeText, label, show = false, autoFocus = false, onSubmitEditing }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={onChangeText}
      placeholder={label}
      placeholderTextColor={colours.placeholder}
      accessibilityLabel={label}
      secureTextEntry={!show}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="off"
      autoFocus={autoFocus}
      onSubmitEditing={onSubmitEditing}
    />
  );
}

const makeStyles = (colours) => StyleSheet.create({
  input: {
    fontSize: 16,
    color: colours.ink,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: radius,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
});
