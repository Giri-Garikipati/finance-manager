/** @jest-environment node */
import { BackupError, checkNewPassword, lockText, readHeader, unlockText } from "./lock";

// A faster scrypt than the real one (2^10 instead of 2^15), so the tests take milliseconds.
// One test below uses the real setting.
const fast = { scrypt: { N: 2 ** 10, r: 8, p: 1 } };
const when = "2026-11-29T10:42:00.000Z";
const text = JSON.stringify({ payments: [{ name: "Swiggy order", amount_minor: 24950 }], note: "₹ and é work too" });

async function expectRefused(promise, message) {
  await expect(promise).rejects.toThrow(BackupError);
  await expect(promise).rejects.toThrow(message);
}

// --- Locking and unlocking ---

test("unlocking with the right password gives back exactly what was locked", async () => {
  const file = await lockText(text, "correct horse", when, fast);
  expect(await unlockText(file, "correct horse")).toBe(text);
});

test("the real scrypt setting works too", async () => {
  const file = await lockText(text, "correct horse", when);
  expect(JSON.parse(file).lock.N).toBe(2 ** 15);
  expect(await unlockText(file, "correct horse")).toBe(text);
});

test("the locked file doesn't contain the data in readable form", async () => {
  const file = await lockText(text, "correct horse", when, fast);
  expect(file).not.toContain("Swiggy");
  expect(file).not.toContain("24950");
});

test("a wrong password is refused", async () => {
  const file = await lockText(text, "correct horse", when, fast);
  await expectRefused(unlockText(file, "correct hors"), "Wrong password, or the file is damaged.");
  await expectRefused(unlockText(file, "Correct horse"), "Wrong password");
});

test("two backups of the same data with the same password look completely different", async () => {
  const first = JSON.parse(await lockText(text, "correct horse", when, fast));
  const second = JSON.parse(await lockText(text, "correct horse", when, fast));
  expect(first.lock.salt).not.toBe(second.lock.salt);
  expect(first.lock.nonce).not.toBe(second.lock.nonce);
  expect(first.data).not.toBe(second.data);
});

test("a password typed with a differently-stored accent still matches", async () => {
  const oneCharacter = "café au lait"; // é as one character
  const twoCharacters = "café au lait"; // e + an accent on top
  const file = await lockText(text, oneCharacter, when, fast);
  expect(await unlockText(file, twoCharacters)).toBe(text);
});

// --- Changed or damaged files ---

test("changing one character of the locked data is noticed", async () => {
  const file = JSON.parse(await lockText(text, "correct horse", when, fast));
  const flipped = file.data[10] === "A" ? "B" : "A";
  file.data = file.data.slice(0, 10) + flipped + file.data.slice(11);
  await expectRefused(unlockText(JSON.stringify(file), "correct horse"), "Wrong password, or the file is damaged.");
});

test("changing the readable date at the top is noticed too", async () => {
  const file = JSON.parse(await lockText(text, "correct horse", when, fast));
  file.createdAt = "2026-12-01T10:42:00.000Z";
  await expectRefused(unlockText(JSON.stringify(file), "correct horse"), "Wrong password");
});

test("a cut-off file is noticed", async () => {
  const file = JSON.parse(await lockText(text, "correct horse", when, fast));
  file.data = file.data.slice(0, 20);
  await expectRefused(unlockText(JSON.stringify(file), "correct horse"), "Wrong password");
});

test.each([
  ["not JSON at all", "hello, I'm a photo"],
  ["JSON from something else", JSON.stringify({ name: "Swiggy order" })],
  ["empty", ""],
])("a file that isn't a backup is refused: %s", (_, fileText) => {
  expect(() => readHeader(fileText)).toThrow("This isn't a Finance Manager backup file.");
});

test("a backup in a newer file layout asks to update the app", async () => {
  const file = JSON.parse(await lockText(text, "correct horse", when, fast));
  file.format = 2;
  expect(() => readHeader(JSON.stringify(file))).toThrow("Update the app first");
});

test("a file asking for a huge scrypt (to use up the phone's memory) is refused before trying", async () => {
  const file = JSON.parse(await lockText(text, "correct horse", when, fast));
  file.lock.N = 2 ** 24;
  expect(() => readHeader(JSON.stringify(file))).toThrow("This backup file is damaged.");
});

test("the date the backup was made can be read without the password", async () => {
  const file = await lockText(text, "correct horse", when, fast);
  expect(readHeader(file).createdAt).toBe(when);
});

// --- New password rules ---

test.each([
  ["short1", "short1", "at least 8"],
  ["long enough", "long enougj", "different"],
  ["x".repeat(201), "x".repeat(201), "at most 200"],
])("password %j typed again as %j is refused (%s)", (password, again, message) => {
  expect(checkNewPassword(password, again)).toMatch(message);
});

test("a password of 8 or more characters, typed the same twice, is accepted", () => {
  expect(checkNewPassword("12345678", "12345678")).toBe("");
  expect(checkNewPassword("  spaces count  ", "  spaces count  ")).toBe("");
});
