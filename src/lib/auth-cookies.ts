import type { Request, Response } from "express";
import { config } from "../config/env.js";
import type { TokenPair } from "./auth-tokens.js";

export const ACCESS_TOKEN_COOKIE = "access_token";
export const REFRESH_TOKEN_COOKIE = "refresh_token";

const cookieOptions = {
  httpOnly: true,
  secure: config.secureCookies,
  sameSite: "lax" as const,
};

export const getRequestCookie = (
  req: Request,
  name: string,
): string | undefined => {
  const prefix = `${name}=`;
  const entry = req.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));

  if (!entry) {
    return undefined;
  }

  try {
    return decodeURIComponent(entry.slice(prefix.length));
  } catch {
    return undefined;
  }
};

export const setAuthCookies = (res: Response, tokens: TokenPair): void => {
  res.cookie(ACCESS_TOKEN_COOKIE, tokens.accessToken, {
    ...cookieOptions,
    path: "/",
    maxAge: tokens.accessExpiresIn * 1000,
  });
  res.cookie(REFRESH_TOKEN_COOKIE, tokens.refreshToken, {
    ...cookieOptions,
    path: "/auth",
    maxAge: tokens.refreshExpiresIn * 1000,
  });
};

export const clearAuthCookies = (res: Response): void => {
  res.clearCookie(ACCESS_TOKEN_COOKIE, { ...cookieOptions, path: "/" });
  res.clearCookie(REFRESH_TOKEN_COOKIE, {
    ...cookieOptions,
    path: "/auth",
  });
};
