import { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/AppError";

interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
}

export function createRateLimiter({ windowMs, maxRequests }: RateLimitOptions) {
  const hits = new Map<string, number[]>();

  return (req: Request, _res: Response, next: NextFunction): void => {
    if (process.env.NODE_ENV === "test") {
      next();
      return;
    }

    const key = req.ip || "unknown";
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((ts) => now - ts < windowMs);

    if (recent.length >= maxRequests) {
      next(new AppError("Too many requests. Please wait a moment.", 429, "RATE_LIMITED"));
      return;
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}
