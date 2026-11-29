// Saving backup files IN THE BROWSER (the preview). The phone uses backupFile.js.
// Same function with the same inputs and results, so the screens don't care which runs.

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

// Picking a backup file to restore: see files/pickTextFile.js (shared with statements).
