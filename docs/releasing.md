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
5. **Checks the APK**: signed with the release key (not the debug key), and asking for no
   permissions at all, so no internet (`mobile/scripts/check-release.js`).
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

### 1. Make the key

Java's `keytool` comes with the Java already on the laptop. In PowerShell:

```powershell
New-Item -ItemType Directory -Force "$HOME\Documents\FinanceManager-keys"
```

```powershell
& "C:\Program Files\Java\jre-1.8\bin\keytool.exe" -genkeypair -v -storetype PKCS12 -keystore "$HOME\Documents\FinanceManager-keys\finance-manager-release.keystore" -alias finance-manager -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Finance Manager"
```

- It asks for a **password** twice: choose a strong one and save it in a password manager.
- `-dname "CN=Finance Manager"` is the name written into the key. It can be read from the
  public APK, so it's deliberately not a person's name.
- `-validity 10000` days is about 27 years.

### 2. Keep it safe

- The key lives **outside the project folder** (`Documents\FinanceManager-keys`), and
  `.gitignore` refuses `.keystore` files anyway: it must never be in the repository.
- Keep **one backup copy** somewhere else (a USB stick, or your own cloud drive). The file
  is protected by its password.

### 3. Give it to GitHub

On github.com: the repository → **Settings** → **Secrets and variables** → **Actions** →
**New repository secret**. Add these four (names exactly as written):

| Name | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | The key file as text: run the command below, then paste |
| `ANDROID_KEYSTORE_PASSWORD` | The password you chose |
| `ANDROID_KEY_ALIAS` | `finance-manager` |
| `ANDROID_KEY_PASSWORD` | The same password (with this kind of key file, the key and the file share one password) |

This copies the key file as text (base64: the file's bytes written as letters and digits):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Documents\FinanceManager-keys\finance-manager-release.keystore")) | Set-Clipboard
```

GitHub encrypts Secrets: builds can use them, but nobody can read them back, not even the
repository's owner, and they're never shown in build logs.
