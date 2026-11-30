/** @jest-environment node */
const { checkVersion, permissionsIn, unexpectedPermissions, versionFromTag } = require("./check-release");

const PACKAGE = "io.github.girigarikipati.financemanager";
const app = (version) => ({ expo: { version, android: { package: PACKAGE, versionCode: 1 } } });

test("a version tag is read without its v", () => {
  expect(versionFromTag("v1.0.0")).toBe("1.0.0");
  expect(versionFromTag("v12.3.45")).toBe("12.3.45");
  expect(versionFromTag("1.0.0")).toBeNull();
  expect(versionFromTag("v1.0")).toBeNull();
  expect(versionFromTag("release")).toBeNull();
});

test("a release only goes ahead when the tag and app.json agree", () => {
  expect(checkVersion(app("1.0.0"), "v1.0.0")).toBe("");
  expect(checkVersion(app("1.0.0"), "v1.0.1")).toMatch("The tag says 1.0.1 but app.json says 1.0.0");
  expect(checkVersion(app("1.0.0"), "latest")).toMatch("isn't a version tag");
});

const DUMP = [
  `package: ${PACKAGE}`,
  `permission: ${PACKAGE}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`,
  `uses-permission: name='${PACKAGE}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'`,
].join("\n");

test("the permissions are read from the APK check's output", () => {
  expect(permissionsIn(DUMP)).toEqual([`${PACKAGE}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`]);
  expect(permissionsIn(`${DUMP}\nuses-permission-sdk-23: name='android.permission.CAMERA'`)).toContain("android.permission.CAMERA");
});

test("an APK with only the app's own private permission passes", () => {
  expect(unexpectedPermissions(permissionsIn(DUMP), PACKAGE)).toEqual([]);
});

test("an APK that asks for the internet (or anything else) fails", () => {
  const withInternet = `${DUMP}\nuses-permission: name='android.permission.INTERNET'`;
  expect(unexpectedPermissions(permissionsIn(withInternet), PACKAGE)).toEqual(["android.permission.INTERNET"]);
  // Another app's private permission isn't allowed either.
  expect(unexpectedPermissions(["com.other.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"], PACKAGE)).toHaveLength(1);
});

test("the notification permissions are allowed, and the internet still isn't", () => {
  const names = [
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.RECEIVE_BOOT_COMPLETED",
    "android.permission.WAKE_LOCK",
    "android.permission.INTERNET",
    "android.permission.ACCESS_NETWORK_STATE",
  ];
  expect(unexpectedPermissions(names, PACKAGE)).toEqual(["android.permission.INTERNET", "android.permission.ACCESS_NETWORK_STATE"]);
});
