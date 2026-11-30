/** @jest-environment node */
// Rules about the installed app itself, checked in app.json (which can't hold comments,
// so the reasons are written here).
import { existsSync } from "fs";
import { join } from "path";
import config from "../app.json";

const { expo } = config;

test("the Android app ID never changes: a new ID would be a different app that starts empty", () => {
  expect(expo.android.package).toBe("io.github.girigarikipati.financemanager");
});

test("the version is written like 1.0.0, and the update number is a whole number above 0", () => {
  // Android installs an update only if its versionCode is higher than the installed one's,
  // so every release raises it by 1.
  expect(expo.version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(Number.isInteger(expo.android.versionCode)).toBe(true);
  expect(expo.android.versionCode).toBeGreaterThan(0);
});

test("Android forbids the app from using the internet, so data can't leave the phone by mistake", () => {
  expect(expo.android.blockedPermissions).toContain("android.permission.INTERNET");
});

test("Android's Auto Backup is off: the data is never copied to Google's servers without you", () => {
  // Without this, Android may quietly copy the app's database to the phone's Google account.
  // The only copies are the password-locked backup files you make yourself.
  expect(expo.android.allowBackup).toBe(false);
});

test("the app asks for no other permissions it doesn't need", () => {
  expect(expo.android.blockedPermissions).toEqual(
    expect.arrayContaining([
      "android.permission.SYSTEM_ALERT_WINDOW", // drawing over other apps (only for Expo's developer menu)
      "android.permission.VIBRATE", // the app never vibrates
      "android.permission.READ_EXTERNAL_STORAGE", // files are picked and shared without it
      "android.permission.WRITE_EXTERNAL_STORAGE",
      "android.permission.ACCESS_NETWORK_STATE", // Firebase's: the app never uses the network
      "com.google.android.c2dm.permission.RECEIVE", // Firebase's push messages: not used
    ])
  );
});

test("every icon and splash picture app.json names exists", () => {
  const splash = expo.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === "expo-splash-screen")[1];
  const pictures = [
    expo.icon,
    expo.web.favicon,
    expo.android.adaptiveIcon.foregroundImage,
    expo.android.adaptiveIcon.monochromeImage,
    splash.image,
  ];
  for (const picture of pictures) {
    expect(existsSync(join(__dirname, "..", picture))).toBe(true);
  }
});
