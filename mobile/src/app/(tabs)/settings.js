import Ionicons from "@expo/vector-icons/Ionicons";
import Constants from "expo-constants";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { APPEARANCE_CHOICES } from "../../appearance/appearance";
import { useAppearance, useScheme } from "../../appearance/ThemeProvider";
import BackupCard from "../../backup/BackupCard";
import NotificationsCard from "../../notifications/NotificationsCard";
import Segmented from "../../components/Segmented";
import TestDataCard from "../../payments/TestDataCard";
import { radius, space, useColours, useStyles } from "../../theme";

// Android's update number from app.json (it goes up by 1 with every release).
const versionCode = Constants.expoConfig?.android?.versionCode;

export default function SettingsScreen() {
  const styles = useStyles(makeStyles);
  const router = useRouter();
  // Goes up by one after a restore. TestDataCard's `key` changes with it, which makes React
  // build that card afresh, so it counts the restored payments.
  const [restores, setRestores] = useState(0);
  const scroller = useRef(null);
  const { backup, at } = useLocalSearchParams();

  // Home's "Back up now" sends ?backup=now: scroll up to the Backup card, which opens its
  // password form (see BackupCard). `at` is new each time, so this runs on every tap.
  useEffect(() => {
    if (backup === "now") scroller.current?.scrollTo({ y: 0, animated: true });
  }, [backup, at]);

  return (
    <ScrollView ref={scroller} style={styles.screen} contentContainerStyle={styles.content}>
      <BackupCard onRestored={() => setRestores(restores + 1)} />

      {/* Payments from your bank's CSV statement (step 8). */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Bank statements</Text>
        <ListLink
          icon="document-text-outline"
          title="Import bank statement"
          hint="Read a CSV statement from your bank; you check every payment first"
          onPress={() => router.push("/import")}
        />
        <ListLink
          icon="git-branch-outline"
          title="Sorting rules"
          hint="Words that sort imported payments into categories"
          onPress={() => router.push("/rules")}
        />
      </View>

      <NotificationsCard />

      <AppearanceCard />

      {/* The lists you can change yourself. */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Your lists</Text>
        <ListLink
          icon="folder-open-outline"
          title="Categories"
          hint="Add, rename or delete categories and sub-categories"
          onPress={() => router.push("/categories")}
        />
        <ListLink
          icon="card-outline"
          title="Payment methods"
          hint="Cash, UPI, cards… add your own"
          onPress={() => router.push("/payment-methods")}
        />
        <ListLink
          icon="pricetag-outline"
          title="Tags"
          hint="Rename or delete the tags on your payments"
          onPress={() => router.push("/tags")}
        />
        <ListLink
          icon="people-outline"
          title="People"
          hint="The people you pay for, who pay you back"
          onPress={() => router.push("/people")}
        />
      </View>

      <View style={[styles.card, styles.about]}>
        <Text style={styles.aboutTitle}>Finance Manager</Text>
        {/* The version comes from app.json, so it's written in one place only. */}
        <Text style={styles.linkHint}>
          Version {Constants.expoConfig?.version}
          {/* Android's update number; the browser preview doesn't have one, so it's left out there. */}
          {versionCode ? ` (update ${versionCode})` : ""}
        </Text>
        <Text style={styles.linkHint}>
          Works without the internet. Your payments stay on this phone and leave it only in backup files
          you share yourself.
        </Text>
      </View>

      {/* __DEV__ is true only in the preview, so this card never appears on your phone. */}
      {__DEV__ && <TestDataCard key={restores} />}
    </ScrollView>
  );
}

/** Light or dark: "Follow phone" (the default), Light or Dark. It changes straight away. */
function AppearanceCard() {
  const styles = useStyles(makeStyles);
  const { appearance, choose } = useAppearance();
  const scheme = useScheme(); // the look in use right now: "light" or "dark"
  return (
    <View style={[styles.card, styles.appearance]}>
      <Text style={styles.aboutTitle}>Appearance</Text>
      <Segmented
        options={APPEARANCE_CHOICES.map((choice) => ({ ...choice, colour: "accent" }))}
        value={appearance}
        onChange={choose}
      />
      <Text style={styles.linkHint}>
        {appearance === "system" ? `The same as your phone (${scheme} right now).` : `Always ${appearance}, whatever your phone uses.`}
      </Text>
    </View>
  );
}

/** One row in "Your lists", opening that list's screen. */
function ListLink({ icon, title, hint, onPress }) {
  const colours = useColours();
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Ionicons name={icon} size={20} color={colours.accent} />
      <View style={styles.text}>
        <Text style={styles.linkTitle}>{title}</Text>
        <Text style={styles.linkHint}>{hint}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colours.muted} />
    </Pressable>
  );
}

const makeStyles = (colours) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.ground },
  content: { padding: space.lg, gap: space.md },
  card: {
    backgroundColor: colours.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colours.line,
    overflow: "hidden",
  },
  cardTitle: { fontSize: 17, fontWeight: "700", color: colours.ink, padding: space.lg, paddingBottom: space.sm },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: 1,
    borderTopColor: colours.line,
  },
  pressed: { backgroundColor: colours.ground },
  about: { padding: space.lg, gap: space.xs },
  appearance: { padding: space.lg, gap: space.sm },
  aboutTitle: { fontSize: 16, fontWeight: "700", color: colours.ink },
  text: { flex: 1, minWidth: 0 },
  linkTitle: { fontSize: 16, fontWeight: "600", color: colours.ink },
  linkHint: { fontSize: 13, color: colours.muted },
});
