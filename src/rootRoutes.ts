import { Router } from "express";
import type { Request, Response } from "express";
import {
  errorHandler,
  notFoundHandler,
} from "./middleware/error.middleware.js";
import { authRoutes } from "./routes/auth.route.js";

export const rootRoutes: Router = Router();

rootRoutes.get("/health", (_req: Request, res: Response) => {
  return res.json({
    type: "success",
    message: "server health ok",
  });
});

// Add application routes here
// rootRoutes.use("/users", userRoutes);
rootRoutes.use("/auth", authRoutes);

// 404 fallback: runs for any request that matched no route above. Keep this
// router mounted last (after any future routers) so it sees every request.
rootRoutes.use(notFoundHandler);

// Central error handler
// fallback so it can catch errors from every handler.
rootRoutes.use(errorHandler);

// add routes from here
