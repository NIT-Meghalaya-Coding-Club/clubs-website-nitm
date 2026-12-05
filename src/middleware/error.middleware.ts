import type { ErrorRequestHandler, RequestHandler } from "express";
import { HttpError } from "../lib/http-error.js";

type ErrorBody = {
  type: "error";
  message: string;
  errors?: unknown;
};

const errorBody = (message: string, errors?: unknown): ErrorBody => ({
  type: "error",
  message,
  ...(errors === undefined ? {} : { errors }),
});

type BodyParserError = SyntaxError & {
  status?: number;
  type?: string;
};

// 404 fallback: runs for any request that matched no route.
export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json(errorBody("Not found"));
};

// Central error handler: turns thrown errors and `next(error)` calls into JSON
// responses instead of Express's default HTML error page.
export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof HttpError) {
    if (error.status >= 500) {
      console.error(error);
    }

    res.status(error.status).json(errorBody(error.message, error.errors));
    return;
  }

  if (
    error instanceof SyntaxError &&
    (error as BodyParserError).type === "entity.parse.failed"
  ) {
    res.status(400).json(errorBody("Invalid JSON body."));
    return;
  }

  console.error(error);

  res.status(500).json(errorBody("Internal server error"));
};
