import {
  createHmac,
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { config } from "../config/env.js";

const KEY_LENGTH = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

const deriveKey = (
  password: string | Buffer,
  salt: Buffer,
  keyLength: number,
): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, SCRYPT_OPTIONS, (error, key) => {
      if (error) {
        reject(error);
      } else {
        resolve(key);
      }
    });
  });

export const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(16);
  const pepperedPassword = createHmac("sha256", config.passwordPepper)
    .update(password, "utf8")
    .digest();
  const derivedKey = await deriveKey(pepperedPassword, salt, KEY_LENGTH);

  return `scrypt-hmac-sha256$16384$8$1$${salt.toString("base64url")}$${derivedKey.toString("base64url")}`;
};

export const isLegacyPasswordHash = (passwordHash: string): boolean =>
  passwordHash.startsWith("scrypt$");

export const verifyPassword = async (
  password: string,
  passwordHash: string,
): Promise<boolean> => {
  const [algorithm, cost, blockSize, parallelization, saltText, keyText] =
    passwordHash.split("$");

  const usesPepper = algorithm === "scrypt-hmac-sha256";

  if (
    (!usesPepper && algorithm !== "scrypt") ||
    cost !== "16384" ||
    blockSize !== "8" ||
    parallelization !== "1" ||
    !saltText ||
    !keyText
  ) {
    return false;
  }

  try {
    const expected = Buffer.from(keyText, "base64url");
    const derivedPassword = usesPepper
      ? createHmac("sha256", config.passwordPepper)
          .update(password, "utf8")
          .digest()
      : password;
    const actual = await deriveKey(
      derivedPassword,
      Buffer.from(saltText, "base64url"),
      expected.length,
    );

    return (
      expected.length === actual.length && timingSafeEqual(expected, actual)
    );
  } catch {
    return false;
  }
};

export const hashRefreshToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");
