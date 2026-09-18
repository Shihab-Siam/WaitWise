import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";

export function errorHandler(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: "Validation failed",
      issues: err.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    });
  }

  const status = typeof err?.status === "number" ? err.status : 500;
  const message = err?.message ?? "Internal server error";

  if (status >= 500) {
    console.error("Unhandled error:", err);
  }

  res.status(status).json({ error: message });
}
