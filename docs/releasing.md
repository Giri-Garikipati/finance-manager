# Releasing the phone app

The Android app is built, signed and published by GitHub, not on a laptop:
[`.github/workflows/android-release.yml`](../.github/workflows/android-release.yml).
Pushing a version tag such as `v1.0.0` starts it. About 10–15 minutes later the APK is on the
repository's **Releases** page, and Obtainium on the phone offers the update.

## What the build does

1. Installs the packages and **runs every test**. Nothing is released if one fails.
2. Checks the **tag matches the version** in `mobile/app.json` (`v1.0.0` needs `"version": "1.0.0"`).
3. Makes the Android project from `app.json` (`npx expo prebuild`) and builds the APK (Gradle).
4. **Signs it with the release key** from the repository's encrypted Secrets.
5. **Checks the APK**: signed with the release key (its fingerprint must match), and asking
   only for the allowed permissions (notifications), never the internet (`mobile/scripts/check-release.js`).
6. Publishes a Release named "Finance Manager 1.0.0" with `finance-manager-1.0.0.apk`.

"Run workflow" on the Actions tab does steps 1–5 and keeps the APK as a download for a
week, without publishing: a test build.

## Making a new release

1. In `mobile/app.json`, raise `expo.version` (for example `1.0.0` → `1.0.1`) **and**
   `expo.android.versionCode` by one (`1` → `2`). Android only installs an update with a
   higher versionCode.
2. Commit and push.
3. Tag the commit and push the tag:
   ```powershell
   git tag v1.0.1
   git push origin v1.0.1
   ```
4. Watch it on the repository's **Actions** tab. When it's green, the release is on the
   **Releases** page.

## The release key (made once)

Every version must be signed with the **same key**: that's how Android knows an update comes
from the same developer and may replace the installed app while keeping its data. If the key
is lost, no update can be installed over the app any more; it would have to be uninstalled
(which deletes its data) and the data restored from a backup file.

### 1. Make the key and give it to GitHub

One script does it (`mobile/scripts/make-release-key.ps1`). From the project folder:

```powershell
powershell -ExecutionPolicy Bypass -File mobile\scripts\make-release-key.ps1
```

- It asks for a **password** twice (nothing shows while typing). Choose a strong one and save
  it in a password manager.
- It makes the key with Java's `keytool` (already on the laptop) in
  `Documents\FinanceManager-keys`. The name written into the key is "Finance Manager": it
  can be read from the public APK, so it's deliberately not a person's name. It lasts 10,000
  days (about 27 years).
- It copies the key file as text (base64: the file's bytes written as letters and digits)
  and opens GitHub's "new secret" page for the repository.

On that page, add **two** secrets (names exactly as written):

| Name | Secret |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Ctrl+V (the script copied it) |
| `ANDROID_KEYSTORE_PASSWORD` | The password you chose |

GitHub encrypts Secrets: builds can use them, but nobody can read them back, not even the
repository's owner, and they're never shown in build logs.

### 2. Keep it safe

- The key lives **outside the project folder** (`Documents\FinanceManager-keys`), and
  `.gitignore` refuses `.keystore` files anyway: it must never be in the repository.
- Keep **one backup copy** somewhere else (a USB stick, or your own cloud drive). The file
  is protected by its password.
