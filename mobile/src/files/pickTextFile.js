// Picking a text file (a backup, a bank statement) ON THE PHONE. The browser preview uses
// pickTextFile.web.js instead: Expo picks the ".web.js" file automatically in a browser.
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";

// Backups and statements are a few MB at most; anything far bigger isn't one, and reading
// it all into memory could crash the app.
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

/**
 * Opens the phone's file picker. Returns { name, text } for the picked file,
 * { name, tooBig: true } for a huge one, or null if you closed the picker.
 */
export async function pickTextFile() {
  // "*/*": any type, because phones don't know our file types (".fmbackup", some ".csv").
  // copyToCacheDirectory: the app gets its own copy, which it's allowed to read.
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
  if (result.canceled) return null;
  const picked = result.assets[0];
  if (picked.size > MAX_FILE_BYTES) return { name: picked.name, tooBig: true };
  return { name: picked.name, text: await new File(picked.uri).text() };
}
