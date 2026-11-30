// Checks the GitHub build runs before publishing an APK (see .github/workflows/android-release.yml).
//   node scripts/check-release.js version v1.0.0         the tag matches app.json's version
//   node scripts/check-release.js permissions perms.txt  the APK asks only for allowed permissions
// The functions are also used by scripts/check-release.test.js.
const { readFileSync } = require("fs");
const { join } = require("path");

// Permissions the finished APK may have. Anything else fails the build, so what the app
// asks for never grows by accident (and the internet stays blocked).
function allowedPermissions(packageName) {
  return [
    // Android adds this to every app on Android 13+: private to the app itself (other apps
    // can't use it to reach it), not a request to the phone.
    `${packageName}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`,
    // Notifications for repeating payments (version 1.0.1):
    "android.permission.POST_NOTIFICATIONS", // showing them (Android asks you first)
    "android.permission.RECEIVE_BOOT_COMPLETED", // booking them again after the phone restarts
    "android.permission.WAKE_LOCK", // keeping the phone awake for a moment when one goes off
  ];
}

/** "v1.0.0" -> "1.0.0"; anything else -> null. */
function versionFromTag(tag) {
  const match = String(tag ?? "").match(/^v(\d+\.\d+\.\d+)$/);
  return match ? match[1] : null;
}

/** A message if the tag and app.json's version don't match, or "" if they do. */
function checkVersion(appConfig, tag) {
  const version = versionFromTag(tag);
  if (!version) return `The tag “${tag}” isn't a version tag like v1.0.0.`;
  if (version !== appConfig.expo.version) {
    return `The tag says ${version} but app.json says ${appConfig.expo.version}. Change one so they match.`;
  }
  return "";
}

/** The permission names in the output of "aapt2 dump permissions": name='...' on each line. */
function permissionsIn(dumpText) {
  return [...String(dumpText).matchAll(/uses-permission(?:-sdk-23)?: name='([^']+)'/g)].map((match) => match[1]);
}

/** The permissions that aren't allowed (empty when everything is fine). */
function unexpectedPermissions(names, packageName) {
  const allowed = allowedPermissions(packageName);
  return names.filter((name) => !allowed.includes(name));
}

module.exports = { versionFromTag, checkVersion, permissionsIn, unexpectedPermissions };

// Run from the command line (not when a test loads this file).
if (require.main === module) {
  const appConfig = JSON.parse(readFileSync(join(__dirname, "..", "app.json"), "utf8"));
  const [what, value] = process.argv.slice(2);
  let problem = "";
  if (what === "version") {
    problem = checkVersion(appConfig, value);
    if (!problem) console.log(`Version ${appConfig.expo.version} (update ${appConfig.expo.android.versionCode}) matches the tag.`);
  } else if (what === "permissions") {
    const names = permissionsIn(readFileSync(value, "utf8"));
    console.log(`The APK asks for: ${names.length ? names.join(", ") : "nothing"}`);
    const unexpected = unexpectedPermissions(names, appConfig.expo.android.package);
    if (unexpected.length) {
      problem = `The APK asks for permissions it shouldn't: ${unexpected.join(", ")}. Block them in app.json (android.blockedPermissions).`;
    }
  } else {
    problem = "Use: check-release.js version <tag> | permissions <file>";
  }
  if (problem) {
    console.error(problem);
    process.exit(1);
  }
}
