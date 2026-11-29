// The password lock for backup files: turns the backup's text into scrambled bytes that only
// the right password turns back. Plain functions with no screens, so they're quick to test.
//
// Two steps, both from the "noble" packages (small, pure JavaScript, so they run the same on
// the phone, in the browser and in the tests):
//   1. scrypt turns the password into a key (the 32-byte secret number the lock uses).
//      It's slow and needs lots of memory on purpose, so guessing passwords takes too long.
//   2. AES-256-GCM locks the text with that key. GCM also seals it: if one character of the
//      file changes, unlocking fails instead of giving back wrong numbers.
import { gcm } from "@noble/ciphers/aes.js";
import { scryptAsync } from "@noble/hashes/scrypt.js";
import { getRandomBytes } from "expo-crypto";

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;

// What the first lines of every backup file say, so the app can recognise one.
export const FILE_APP = "finance-manager";
export const FILE_KIND = "backup";
// The layout of the file itself (not the database version, which is inside the lock).
// If the layout ever changes, this goes up to 2 and the app learns to read both.
export const FILE_FORMAT = 1;

// How hard scrypt works: N is doubled to make guessing slower (and the lock slower too).
// It's saved in each file, so it can be raised later and old files still open.
// 2^15 with r = 8 uses 32 MB of memory. Step 7 checks the speed on the real phone.
export const SCRYPT = { N: 2 ** 15, r: 8, p: 1 };
// A file can't ask for more than this (2^17 uses 128 MB), so a made-up file can't make
// the phone run out of memory.
const SCRYPT_N_MAX = 2 ** 17;

const SALT_BYTES = 16;
const NONCE_BYTES = 12; // the size GCM is designed for
const KEY_BYTES = 32; // 32 bytes = 256 bits: "AES-256"

/** A problem with a backup file, with a message to show as it is. */
export class BackupError extends Error {}

const WRONG_PASSWORD = "Wrong password, or the file is damaged.";
const NOT_A_BACKUP = "This isn't a Finance Manager backup file.";
const DAMAGED = "This backup file is damaged.";

/**
 * Checks a new backup password, typed twice. Returns an error message, or "" if it's fine.
 * Spaces count as part of the password, exactly as typed.
 */
export function checkNewPassword(password, again) {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (password.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;
  if (password !== again) return "The two passwords are different.";
  return "";
}

/**
 * Locks `text` with `password`. Returns the backup file's contents as text (JSON).
 * createdAt: when the backup was made (an ISO date-time like "2026-11-29T10:42:00.000Z").
 * options: { scrypt, random } only change in tests (a faster scrypt, a fixed random source).
 */
export async function lockText(text, password, createdAt, options = {}) {
  const random = options.random ?? getRandomBytes;
  const header = {
    app: FILE_APP,
    kind: FILE_KIND,
    format: FILE_FORMAT,
    createdAt,
    lock: {
      kdf: "scrypt",
      ...(options.scrypt ?? SCRYPT),
      // A fresh random "salt" for every file: the same password gives a different key each
      // time, so nobody can prepare a list of keys for common passwords in advance.
      salt: toBase64(random(SALT_BYTES)),
      cipher: "aes-256-gcm",
      // A fresh random "nonce" too: GCM must never use the same key and nonce twice.
      nonce: toBase64(random(NONCE_BYTES)),
    },
  };
  const key = await makeKey(password, header.lock);
  const locked = gcm(key, fromBase64(header.lock.nonce), sealed(header)).encrypt(utf8(text));
  return JSON.stringify({ ...header, data: toBase64(locked) });
}

/**
 * The readable part of a backup file: when it was made. Throws BackupError if the text isn't
 * a backup file this app can read. Needs no password; it's shown before asking for one.
 */
export function readHeader(fileText) {
  let file;
  try {
    file = JSON.parse(fileText);
  } catch {
    throw new BackupError(NOT_A_BACKUP);
  }
  if (!file || file.app !== FILE_APP || file.kind !== FILE_KIND) throw new BackupError(NOT_A_BACKUP);
  if (file.format !== FILE_FORMAT) {
    throw new BackupError("This backup was made by a newer version of the app. Update the app first.");
  }
  const lock = file.lock;
  const fine =
    typeof file.createdAt === "string" &&
    !Number.isNaN(Date.parse(file.createdAt)) &&
    lock &&
    lock.kdf === "scrypt" &&
    lock.cipher === "aes-256-gcm" &&
    isPowerOfTwo(lock.N) &&
    lock.N <= SCRYPT_N_MAX &&
    lock.r === 8 &&
    lock.p === 1 &&
    typeof lock.salt === "string" &&
    typeof lock.nonce === "string" &&
    typeof file.data === "string";
  if (!fine) throw new BackupError(DAMAGED);
  return file;
}

/** Unlocks a backup file's contents with `password`. Returns the text that was locked. */
export async function unlockText(fileText, password) {
  const file = readHeader(fileText);
  const { data, ...header } = file;
  try {
    const key = await makeKey(password, header.lock);
    const text = gcm(key, fromBase64(header.lock.nonce), sealed(header)).decrypt(fromBase64(data));
    return fromUtf8(text);
  } catch {
    // To GCM, a wrong password and a changed file look the same: the seal doesn't match.
    throw new BackupError(WRONG_PASSWORD);
  }
}

// --- Helpers ---

/** Password → key with scrypt. The async version pauses now and then, so the screen keeps moving. */
function makeKey(password, lock) {
  // The same letter can be stored in two ways (é as one character, or e + accent). NFC picks
  // one, so a password typed on a different keyboard or phone still matches.
  return scryptAsync(utf8(password.normalize("NFC")), fromBase64(lock.salt), {
    N: lock.N,
    r: lock.r,
    p: lock.p,
    dkLen: KEY_BYTES,
  });
}

/**
 * The readable header, in a fixed order, to include in GCM's seal. Then changing even the
 * date at the top of the file makes unlocking fail.
 */
function sealed(header) {
  const { lock } = header;
  return utf8(
    JSON.stringify([
      header.app, header.kind, header.format, header.createdAt,
      lock.kdf, lock.N, lock.r, lock.p, lock.salt, lock.cipher, lock.nonce,
    ])
  );
}

function isPowerOfTwo(n) {
  return Number.isInteger(n) && n >= 2 && (n & (n - 1)) === 0;
}

function utf8(text) {
  return new TextEncoder().encode(text);
}

function fromUtf8(bytes) {
  // fatal: refuse bytes that aren't real text instead of quietly swapping in "?" marks.
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

// Base64 writes bytes as plain letters and digits, so they fit in a text (JSON) file.
// btoa/atob only take "binary strings" (one character per byte), so convert in chunks.
export function toBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function fromBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
