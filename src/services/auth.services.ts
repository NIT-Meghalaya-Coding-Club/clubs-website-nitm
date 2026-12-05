import { Pool, type PoolClient } from "pg";
import { config } from "../config/env.js";
import {
  hashPassword,
  hashRefreshToken,
  isLegacyPasswordHash,
  verifyPassword,
} from "../lib/auth-crypto.js";
import { HttpError } from "../lib/http-error.js";
import {
  createTokenPair,
  verifyAuthToken,
  type TokenPair,
} from "../lib/auth-tokens.js";
import type { LoginInput, RegisterInput } from "../schemas/auth.schemas.js";
import type { AuthUser, UserRole } from "../types/auth.js";

const pool = new Pool({ connectionString: config.databaseUrl });
const DUMMY_PASSWORD_HASH = `scrypt$16384$8$1$${Buffer.alloc(16).toString("base64url")}$${Buffer.alloc(64).toString("base64url")}`;

type CredentialsRow = {
  id: number;
  name: string;
  email: string;
  passwordHash: string | null;
  isAdmin: boolean;
};

type RefreshRow = CredentialsRow & {
  tokenId: number;
  expiresAt: Date;
  revokedAt: Date | null;
};

const roleFor = (isAdmin: boolean): UserRole => (isAdmin ? "ADMIN" : "USER");

const authUserFor = (
  row: Pick<CredentialsRow, "id" | "name" | "email" | "isAdmin">,
): AuthUser => ({
  id: row.id,
  name: row.name,
  email: row.email,
  role: roleFor(row.isAdmin),
});

const issueTokenPair = async (
  client: PoolClient,
  user: AuthUser,
): Promise<TokenPair> => {
  const { refreshId: _refreshId, ...pair } = await createTokenPair(
    user.id,
    user.role,
  );

  await client.query(
    `INSERT INTO "AuthRefreshToken" ("userId", "tokenHash", "expiresAt", "createdAt")
     VALUES ($1, $2, NOW() + ($3 * INTERVAL '1 second'), NOW())`,
    [
      user.id,
      hashRefreshToken(pair.refreshToken),
      config.refreshTokenTtlSeconds,
    ],
  );

  return pair;
};

const withTransaction = async <T>(
  callback: (client: PoolClient) => Promise<T>,
): Promise<T> => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const register = async (input: RegisterInput) =>
  withTransaction(async (client) => {
    const passwordHash = await hashPassword(input.password);
    let result;

    try {
      result = await client.query<CredentialsRow>(
        `INSERT INTO "User" ("name", "email", "rollNo", "contactNo", "passwordHash", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
         RETURNING "id", "name", "email", "passwordHash", FALSE AS "isAdmin"`,
        [
          input.name,
          input.email,
          input.rollNo,
          input.contactNo ?? null,
          passwordHash,
        ],
      );
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505"
      ) {
        throw new HttpError(
          409,
          "An account with those details already exists.",
        );
      }

      throw error;
    }

    const row = result.rows[0];

    if (!row) {
      throw new HttpError(500, "Could not create account.");
    }

    const user = authUserFor(row);
    const tokens = await issueTokenPair(client, user);

    return { user, tokens };
  });

export const login = async (input: LoginInput) => {
  const credentials = await pool.query<CredentialsRow>(
    `SELECT u."id", u."name", u."email", u."passwordHash",
            EXISTS (SELECT 1 FROM "Admin" a WHERE a."userId" = u."id") AS "isAdmin"
     FROM "User" u
     WHERE u."email" = $1`,
    [input.email],
  );
  const row = credentials.rows[0];
  const passwordMatches = await verifyPassword(
    input.password,
    row?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );

  if (!row?.passwordHash || !passwordMatches) {
    throw new HttpError(401, "Invalid email or password.");
  }

  if (isLegacyPasswordHash(row.passwordHash)) {
    const upgradedHash = await hashPassword(input.password);
    await pool.query(
      `UPDATE "User" SET "passwordHash" = $1 WHERE "id" = $2 AND "passwordHash" = $3`,
      [upgradedHash, row.id, row.passwordHash],
    );
  }

  return withTransaction(async (client) => {
    const user = authUserFor(row);
    const tokens = await issueTokenPair(client, user);
    return { user, tokens };
  });
};

export const getUser = async (id: number): Promise<AuthUser> => {
  const result = await pool.query<
    Pick<CredentialsRow, "id" | "name" | "email" | "isAdmin">
  >(
    `SELECT u."id", u."name", u."email",
            EXISTS (SELECT 1 FROM "Admin" a WHERE a."userId" = u."id") AS "isAdmin"
     FROM "User" u
     WHERE u."id" = $1`,
    [id],
  );
  const row = result.rows[0];

  if (!row) {
    throw new HttpError(404, "User not found.");
  }

  return authUserFor(row);
};

export const refresh = async (refreshToken: string) => {
  let claims;

  try {
    claims = await verifyAuthToken(refreshToken, "refresh");
  } catch {
    throw new HttpError(401, "Invalid or expired refresh token.");
  }

  if (!claims.jti) {
    throw new HttpError(401, "Invalid or expired refresh token.");
  }

  const result = await withTransaction(async (client) => {
    const result = await client.query<RefreshRow>(
      `SELECT rt."id" AS "tokenId", rt."expiresAt", rt."revokedAt",
              u."id", u."name", u."email", u."passwordHash",
              EXISTS (SELECT 1 FROM "Admin" a WHERE a."userId" = u."id") AS "isAdmin"
       FROM "AuthRefreshToken" rt
       JOIN "User" u ON u."id" = rt."userId"
       WHERE rt."tokenHash" = $1
       FOR UPDATE OF rt`,
      [hashRefreshToken(refreshToken)],
    );
    const row = result.rows[0];

    if (
      !row ||
      row.revokedAt ||
      row.expiresAt <= new Date() ||
      row.id !== Number(claims.sub)
    ) {
      if (row?.revokedAt) {
        await client.query(
          `UPDATE "AuthRefreshToken" SET "revokedAt" = NOW()
           WHERE "userId" = $1 AND "revokedAt" IS NULL`,
          [row.id],
        );
      }

      return { replayDetected: Boolean(row?.revokedAt), result: null };
    }

    await client.query(
      `UPDATE "AuthRefreshToken" SET "revokedAt" = NOW() WHERE "id" = $1`,
      [row.tokenId],
    );

    const user = authUserFor(row);
    const tokens = await issueTokenPair(client, user);
    return { replayDetected: false, result: { user, tokens } };
  });

  if (result.replayDetected || !result.result) {
    throw new HttpError(401, "Invalid or expired refresh token.");
  }

  return result.result;
};

export const logout = async (refreshToken: string): Promise<void> => {
  try {
    await verifyAuthToken(refreshToken, "refresh");
  } catch {
    return;
  }

  await pool.query(
    `UPDATE "AuthRefreshToken" SET "revokedAt" = NOW()
     WHERE "tokenHash" = $1 AND "revokedAt" IS NULL`,
    [hashRefreshToken(refreshToken)],
  );
};

export const authenticateUser = async (accessToken: string) => {
  const claims = await verifyAuthToken(accessToken, "access");
  return { id: Number(claims.sub), role: claims.role };
};
