// Saving and picking backup files ON THE PHONE. The browser preview uses backupFile.web.js
// instead: Expo picks the ".web.js" file automatically when the app runs in a browser.
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

// A backup of years of payments is a few MB at most; anything far bigger isn't one, and
// reading it all into memory could crash the app.
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

/**
 * Writes the backup into the app's temporary folder, then opens the phone's share sheet
 * (the menu you see when sharing a photo) so you choose where it goes: Files, Google Drive,
 * a message to yourself... Resolves when the share sheet closes.
 */
export async function saveBackupFile(fileName, fileText) {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete(); // a backup made earlier the same day
  file.create();
  await file.write(fileText);
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/octet-stream",
    UTI: "public.data", // the iPhone's word for "any file"
    dialogTitle: "Save your backup",
  });
}

/**
 * Opens the phone's file picker. Returns { name, text } for the picked file, or null if
 * you closed the picker without picking one.
 */
export async function pickBackupFile() {
  // "*/*": any type, because phones don't know our ".fmbackup" file type.
  // copyToCacheDirectory: the app gets its own copy, which it's allowed to read.
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
  if (result.canceled) return null;
  const picked = result.assets[0];
  if (picked.size > MAX_FILE_BYTES) return { name: picked.name, tooBig: true };
  return { name: picked.name, text: await new File(picked.uri).text() };
}
