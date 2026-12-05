import type { RequestHandler } from "express";
import {
  clearAuthCookies,
  getRequestCookie,
  REFRESH_TOKEN_COOKIE,
  setAuthCookies,
} from "../lib/auth-cookies.js";
import { HttpError } from "../lib/http-error.js";
import { loginSchema, registerSchema } from "../schemas/auth.schemas.js";
import * as authService from "../services/auth.services.js";

export const register: RequestHandler = async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new HttpError(400, "Invalid request body.", parsed.error.issues);
  }

  const result = await authService.register(parsed.data);
  setAuthCookies(res, result.tokens);
  res.status(201).json({ type: "success" });
};

export const login: RequestHandler = async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new HttpError(400, "Invalid request body.", parsed.error.issues);
  }

  const result = await authService.login(parsed.data);
  setAuthCookies(res, result.tokens);
  res.json({ type: "success" });
};

export const me: RequestHandler = async (req, res) => {
  if (!req.auth) {
    throw new HttpError(401, "Authentication required.");
  }

  const user = await authService.getUser(req.auth.id);
  res.json({ type: "success", user });
};

export const refresh: RequestHandler = async (req, res) => {
  const refreshToken = getRequestCookie(req, REFRESH_TOKEN_COOKIE);

  if (!refreshToken) {
    clearAuthCookies(res);
    throw new HttpError(401, "Refresh cookie required.");
  }

  try {
    const result = await authService.refresh(refreshToken);
    setAuthCookies(res, result.tokens);
    res.json({ type: "success" });
  } catch (error) {
    // Clear stale cookies before letting the central handler format the error.
    clearAuthCookies(res);
    throw error;
  }
};

export const logout: RequestHandler = async (req, res) => {
  const refreshToken = getRequestCookie(req, REFRESH_TOKEN_COOKIE);

  if (refreshToken) {
    await authService.logout(refreshToken);
  }

  clearAuthCookies(res);
  res.json({ type: "success", message: "Logged out." });
};
