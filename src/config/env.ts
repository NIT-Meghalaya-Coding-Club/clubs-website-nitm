import "dotenv/config";

const DEFAULT_PORT = 3000;

const requiredValue = (name: string): string => {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
};

const requiredSecret = (name: string): string => {
  const value = requiredValue(name);

  if (value.length < 32) {
    throw new Error(`${name} must be at least 32 characters long.`);
  }

  return value;
};

const parsePositiveInteger = (name: string, defaultValue: number): number => {
  const value = process.env[name]?.trim();

  if (value === undefined || value === "") {
    return defaultValue;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer number of seconds.`);
  }

  return parsed;
};

const parsePort = (value: string | undefined): number => {
  if (value === undefined || value.trim() === "") {
    return DEFAULT_PORT;
  }

  const port = Number(value);

  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PORT environment value: "${value}"`);
  }

  return port;
};

const jwtAccessSecret = requiredSecret("JWT_ACCESS_SECRET");
const jwtRefreshSecret = requiredSecret("JWT_REFRESH_SECRET");
const passwordPepper = requiredSecret("PASSWORD_PEPPER");

if (new Set([jwtAccessSecret, jwtRefreshSecret, passwordPepper]).size !== 3) {
  throw new Error("JWT secrets and PASSWORD_PEPPER must all be different.");
}

export const config = {
  port: parsePort(process.env.PORT),
  databaseUrl: requiredValue("DATABASE_URL"),
  secureCookies: process.env.NODE_ENV === "production",
  jwtAccessSecret,
  jwtRefreshSecret,
  passwordPepper,
  accessTokenTtlSeconds: parsePositiveInteger(
    "ACCESS_TOKEN_TTL_SECONDS",
    15 * 60,
  ),
  refreshTokenTtlSeconds: parsePositiveInteger(
    "REFRESH_TOKEN_TTL_SECONDS",
    30 * 24 * 60 * 60,
  ),
} as const;
