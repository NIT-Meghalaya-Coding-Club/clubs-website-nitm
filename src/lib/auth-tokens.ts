import { randomUUID } from "node:crypto";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { config } from "../config/env.js";
import type { UserRole } from "../types/auth.js";

const ISSUER = "clubs-website-nitm";
const AUDIENCE = "clubs-website-api";
const accessKey = new TextEncoder().encode(config.jwtAccessSecret);
const refreshKey = new TextEncoder().encode(config.jwtRefreshSecret);

export type TokenPair = {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  accessExpiresIn: number;
  refreshExpiresIn: number;
};

export type VerifiedAuthToken = JWTPayload & {
  role: UserRole;
  token_use: "access" | "refresh";
};

const signToken = async (
  userId: number,
  role: UserRole,
  tokenUse: VerifiedAuthToken["token_use"],
  expiresIn: number,
  jwtId?: string,
): Promise<string> => {
  const token = new SignJWT({ role, token_use: tokenUse })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime(`${expiresIn}s`);

  if (jwtId) {
    token.setJti(jwtId);
  }

  return token.sign(tokenUse === "access" ? accessKey : refreshKey);
};

export const createTokenPair = async (
  userId: number,
  role: UserRole,
): Promise<TokenPair & { refreshId: string }> => {
  const refreshId = randomUUID();
  const [accessToken, refreshToken] = await Promise.all([
    signToken(userId, role, "access", config.accessTokenTtlSeconds),
    signToken(
      userId,
      role,
      "refresh",
      config.refreshTokenTtlSeconds,
      refreshId,
    ),
  ]);

  return {
    accessToken,
    refreshToken,
    tokenType: "Bearer",
    accessExpiresIn: config.accessTokenTtlSeconds,
    refreshExpiresIn: config.refreshTokenTtlSeconds,
    refreshId,
  };
};

export const verifyAuthToken = async (
  token: string,
  tokenUse: VerifiedAuthToken["token_use"],
): Promise<VerifiedAuthToken> => {
  const { payload, protectedHeader } = await jwtVerify(
    token,
    tokenUse === "access" ? accessKey : refreshKey,
    { issuer: ISSUER, audience: AUDIENCE, algorithms: ["HS256"] },
  );

  if (
    protectedHeader.typ !== "JWT" ||
    payload.token_use !== tokenUse ||
    (payload.role !== "USER" && payload.role !== "ADMIN") ||
    !payload.sub ||
    !/^[1-9]\d*$/.test(payload.sub)
  ) {
    throw new Error("Invalid token claims");
  }

  return payload as VerifiedAuthToken;
};
