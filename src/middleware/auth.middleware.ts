import type { RequestHandler } from "express";
import { ACCESS_TOKEN_COOKIE, getRequestCookie } from "../lib/auth-cookies.js";
import { HttpError } from "../lib/http-error.js";
import { authenticateUser } from "../services/auth.services.js";
import type { UserRole } from "../types/auth.js";

export const authenticate: RequestHandler = async (req, _res, next) => {
  const accessToken = getRequestCookie(req, ACCESS_TOKEN_COOKIE);

  if (!accessToken) {
    next(new HttpError(401, "Authentication required."));
    return;
  }

  try {
    req.auth = await authenticateUser(accessToken);
  } catch {
    next(new HttpError(401, "Invalid or expired access token."));
    return;
  }

  next();
};

export const requireRole =
  (...allowedRoles: UserRole[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth) {
      next(new HttpError(401, "Authentication required."));
      return;
    }

    if (!allowedRoles.includes(req.auth.role)) {
      next(new HttpError(403, "Insufficient permissions."));
      return;
    }

    next();
  };
