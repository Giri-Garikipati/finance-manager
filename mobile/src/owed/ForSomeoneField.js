import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import ChoiceChips from "../components/ChoiceChips";
import { addDays, dayLabel, shortDateLabel } from "../dates";
import { getNotifySettings } from "../notifications/notifyDb";
import { cleanPersonName, listPeople, PERSON_NAME_MAX } from "../people/peopleDb";
import { radius, space, useColours, useStyles } from "../theme";
import { REMIND_CHOICES, REMIND_EVERY_DAYS } from "./owed";

const DEFAULT_REMIND_DAYS = 3;

/**
 * The payment form's "Paid for someone else" part (or, for money in, "Someone paying me
 * back"): a tick box, then who it was (tap a name or add one) and, for money out, when to
 * remind you that they owe you.
 *
 * value:    { forSomeone, person, remindOn }: the tick, the name ("Mom") and the first
 *           reminder day ("2026-12-09", or null for none)
 * onChange: called with the new value
 * error:    a message about the person, from validatePayment
 */
export default function ForSomeoneField({ type, value, today, error, onChange }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  const db = useSQLiteContext();
  const [people, setPeople] = useState([]);
  const [notifyOn, setNotifyOn] = useState(true);
  const [newName, setNewName] = useState("");
  const [nameError, setNameError] = useState("");
  const expense = type === "expense";

  // The names already used, and whether notifications are on (for the hint below).
  useFocusEffect(
    useCallback(() => {
      listPeople(db).then(setPeople);
      getNotifySettings(db).then((settings) => setNotifyOn(settings.on));
    }, [db])
  );

  function toggle() {
    const on = !value.forSomeone;
    // Ticking it for the first time starts with a reminder in 3 days.
    const remindOn = on && !value.person && value.remindOn == null ? addDays(today, DEFAULT_REMIND_DAYS) : value.remindOn;
    onChange({ ...value, forSomeone: on, remindOn });
  }

  // Adds the typed name; one that's already on the list (any capital letters) is picked instead.
  function addTypedName() {
    const cleaned = cleanPersonName(newName);
    if (cleaned.error) return setNameError(cleaned.error);
    if (cleaned.name === null) return;
    const existing = people.find((person) => person.name.toLocaleLowerCase() === cleaned.name.toLocaleLowerCase());
    onChange({ ...value, person: existing ? existing.name : cleaned.name });
    setNewName("");
    setNameError("");
  }

  // Every saved name, plus a new one picked for this payment.
  const names = people.map((person) => person.name);
  if (value.person && !names.includes(value.person)) names.push(value.person);
  // The reminder chip that matches the saved day, if any.
  const chosen = REMIND_CHOICES.find((choice) =>
    choice.days === 0 ? value.remindOn == null : value.remindOn === addDays(today, choice.days)
  );
  const who = value.person ? `${value.person} pays` : "they pay";

  return (
    <View style={styles.field}>
      <Pressable onPress={toggle} accessibilityRole="checkbox" aria-checked={value.forSomeone} style={styles.check}>
        <Ionicons
          name={value.forSomeone ? "checkbox" : "square-outline"}
          size={22}
          color={value.forSomeone ? colours.accent : colours.muted}
        />
        <View style={styles.checkText}>
          <Text style={styles.checkTitle}>{expense ? "Paid for someone else" : "Someone paying me back"}</Text>
          <Text style={styles.hint}>
            {expense
              ? "They’ll pay you back, so it isn’t counted as your spending."
              : "Money back for something you paid for them. It isn’t counted as income."}
          </Text>
        </View>
      </Pressable>

      {value.forSomeone && (
        <View style={styles.inner}>
          <Text style={styles.label}>{expense ? "Who was it for?" : "Who paid you back?"}</Text>
          {names.length > 0 && (
            <ChoiceChips
              options={names.map((name) => ({ id: name, label: name }))}
              selectedIds={value.person ? [value.person] : []}
              onToggle={(name) => onChange({ ...value, person: value.person === name ? null : name })}
            />
          )}
          <View style={styles.nameRow}>
            <TextInput
              style={styles.nameInput}
              value={newName}
              onChangeText={(text) => {
                setNewName(text);
                setNameError("");
              }}
              placeholder={names.length > 0 ? "Someone new" : "A name, e.g. Mom"}
              placeholderTextColor={colours.placeholder}
              maxLength={PERSON_NAME_MAX}
              onSubmitEditing={addTypedName}
              returnKeyType="done"
              accessibilityLabel="New name"
            />
            <Pressable onPress={addTypedName} style={styles.add} accessibilityRole="button" accessibilityLabel="Add name">
              <Ionicons name="add" size={18} color={colours.accent} />
              <Text style={styles.addText}>Add</Text>
            </Pressable>
          </View>
          {(nameError || error) && <Text style={styles.error}>{nameError || error}</Text>}

          {expense && (
            <>
              <Text style={styles.label}>Remind me</Text>
              <ChoiceChips
                options={REMIND_CHOICES.map((choice) => ({ id: choice.days, label: choice.label }))}
                selectedIds={chosen ? [chosen.days] : []}
                onToggle={(days) => onChange({ ...value, remindOn: days === 0 ? null : addDays(today, days) })}
              />
              <Text style={styles.hint}>{reminderText(value.remindOn, today, who)}</Text>
              {value.remindOn && !notifyOn && (
                <Text style={styles.hint}>
                  Notifications are off, so you’ll see it on Home only. To get reminders: Settings → Notifications → On.
                </Text>
              )}
            </>
          )}
        </View>
      )}
    </View>
  );
}

/** When the reminders come, in words. `who` is like "Mom pays". */
function reminderText(remindOn, today, who) {
  if (!remindOn) return `No reminders. It still shows on Home under “Owed to you” until ${who} you back.`;
  const every = `every ${REMIND_EVERY_DAYS} days until ${who} you back`;
  if (remindOn < today) return `Reminders started ${shortDateLabel(remindOn, today)}: one ${every}.`;
  // "tomorrow, 7 Dec" (small letter, mid-sentence), "Wed, 9 Dec"
  const day = dayLabel(remindOn, today).replace(/^(Today|Tomorrow)/, (word) => word.toLowerCase());
  return `First reminder ${day}, then ${every}.`;
}

const makeStyles = (colours) => StyleSheet.create({
  field: { gap: space.sm },
  check: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  checkText: { flex: 1, minWidth: 0, gap: 2 },
  checkTitle: { fontSize: 15, fontWeight: "600", color: colours.ink },
  inner: { gap: space.sm, paddingLeft: space.xl },
  label: { fontSize: 13, fontWeight: "600", color: colours.muted },
  hint: { fontSize: 13, lineHeight: 18, color: colours.muted },
  error: { fontSize: 13, color: colours.bad },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
  },
  nameInput: { flex: 1, minWidth: 0, fontSize: 16, color: colours.ink, paddingHorizontal: space.md, paddingVertical: space.md },
  add: { flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: space.md, paddingVertical: space.md },
  addText: { fontSize: 15, fontWeight: "600", color: colours.accent },
});
