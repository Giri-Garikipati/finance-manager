import ComingSoon from "../../components/ComingSoon";
import TestDataCard from "../../payments/TestDataCard";

export default function SettingsScreen() {
  return (
    <ComingSoon
      step={6}
      title="Backups and settings"
      description="Export a password-protected backup file to move your data to a new phone, and import it there."
    >
      {/* __DEV__ is true only in the preview, so this card never appears on your phone. */}
      {__DEV__ && <TestDataCard />}
    </ComingSoon>
  );
}
