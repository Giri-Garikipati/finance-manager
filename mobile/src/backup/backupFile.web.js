// Saving and picking backup files IN THE BROWSER (the preview). The phone uses backupFile.js.
// Same two functions with the same inputs and results, so the screens don't care which runs.
import * as DocumentPicker from "expo-document-picker";

export const MAX_FILE_BYTES = 50 * 1024 * 1024;

/** Downloads the backup file, like any download in the browser. */
export async function saveBackupFile(fileName, fileText) {
  const blob = new Blob([fileText], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before letting go of the data.
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Opens the browser's file picker. Returns { name, text }, or null if nothing was picked. */
export async function pickBackupFile() {
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*" });
  if (result.canceled) return null;
  const picked = result.assets[0];
  if (picked.size > MAX_FILE_BYTES) return { name: picked.name, tooBig: true };
  return { name: picked.name, text: await picked.file.text() };
}
