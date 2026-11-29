// Picking a text file IN THE BROWSER (the preview). The phone uses pickTextFile.js.
import * as DocumentPicker from "expo-document-picker";

export const MAX_FILE_BYTES = 50 * 1024 * 1024;

/** Opens the browser's file picker. Same results as on the phone. */
export async function pickTextFile() {
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*" });
  if (result.canceled) return null;
  const picked = result.assets[0];
  if (picked.size > MAX_FILE_BYTES) return { name: picked.name, tooBig: true };
  return { name: picked.name, text: await picked.file.text() };
}
