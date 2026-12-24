import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const KEY_LEN = 64;
const PREFIX = "scrypt";

// Lazy-initialized real scrypt dummy hash to equalize timing when a login email does not exist
let cachedDummyHashPromise: Promise<string> | null = null;

function getDummyHash(): Promise<string> {
  if (!cachedDummyHashPromise) {
    const salt = "dental-mvp-dummy-salt-0011223344";
    cachedDummyHashPromise = scrypt("dummy-password-not-real", salt, KEY_LEN).then(
      (derived) => `${PREFIX}$${salt}$${(derived as Buffer).toString("hex")}`
    );
  }
  return cachedDummyHashPromise;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, KEY_LEN)) as Buffer;
  return `${PREFIX}$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== PREFIX) {
    return false;
  }

  const salt = parts[1];
  const expectedHex = parts[2];
  if (!salt || !expectedHex) {
    return false;
  }

  const expected = Buffer.from(expectedHex, "hex");
  // Always derive exactly KEY_LEN bytes regardless of stored hash length
  const derived = (await scrypt(password, salt, KEY_LEN)) as Buffer;

  if (derived.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(derived, expected);
}

export async function dummyVerifyPassword(password: string): Promise<void> {
  const dummyHash = await getDummyHash();
  await verifyPassword(password, dummyHash);
}
