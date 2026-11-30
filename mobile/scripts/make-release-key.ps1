# Makes the app's release key (once), copies it to the clipboard as text, and opens GitHub's
# page for adding it as a Secret. See docs/releasing.md.
# Run with:  powershell -ExecutionPolicy Bypass -File mobile\scripts\make-release-key.ps1

$folder = Join-Path $HOME "Documents\FinanceManager-keys"
$key = Join-Path $folder "finance-manager-release.keystore"

if (Test-Path $key) {
    Write-Host "A key already exists at $key, so no new one is made (it must never change)."
} else {
    New-Item -ItemType Directory -Force $folder | Out-Null
    $keytool = "C:\Program Files\Java\jre-1.8\bin\keytool.exe"
    if (-not (Test-Path $keytool)) { $keytool = "keytool" }

    Write-Host ""
    Write-Host "Choose a password for the key and save it in a password manager."
    Write-Host "Type it, press Enter, then type it again. Nothing shows while you type: that's normal."
    Write-Host ""
    # -dname is the name written into the key. Anyone can read it from the APK, so it's the
    # app's name, not a person's.
    & $keytool -genkeypair -storetype PKCS12 -keystore $key -alias finance-manager `
        -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Finance Manager"

    if (-not (Test-Path $key)) {
        Write-Host "The key wasn't made. Run this again." -ForegroundColor Red
        exit 1
    }
    Write-Host ""
    Write-Host "Key made: $key" -ForegroundColor Green
    Write-Host "Copy that file to a USB stick or your own cloud drive as a backup."
}

# The key file as text (base64), ready to paste into GitHub.
[Convert]::ToBase64String([IO.File]::ReadAllBytes($key)) | Set-Clipboard
Write-Host ""
Write-Host "The key is copied. On the GitHub page that opens:" -ForegroundColor Green
Write-Host "  Name:   ANDROID_KEYSTORE_BASE64"
Write-Host "  Secret: press Ctrl+V, then click 'Add secret'"
Start-Process "https://github.com/Giri-Garikipati/finance-manager/settings/secrets/actions/new"
