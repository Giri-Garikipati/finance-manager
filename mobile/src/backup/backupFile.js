// Saving backup files ON THE PHONE. The browser preview uses backupFile.web.js
// instead: Expo picks the ".web.js" file automatically when the app runs in a browser.
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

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

// Picking a backup file to restore: see files/pickTextFile.js (shared with statements).
