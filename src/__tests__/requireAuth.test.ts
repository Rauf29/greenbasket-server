import { NextFunction, Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { requireRole } from "../middleware/requireAuth";
import { AppError } from "../utils/AppError";

describe("requireRole middleware", () => {
  it("returns 401 when req.user is missing", () => {
    const req = {} as Request;
    const res = {} as Response;
    const next = vi.fn() as unknown as NextFunction;

    requireRole("admin")(req, res, next);
    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0] as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(401);
  });

  it("returns 403 when user role is not allowed", () => {
    const req = {
      user: {
        id: "u1",
        email: "cust@example.com",
        name: "Customer",
        role: "customer",
        isActive: true,
      },
    } as Request;
    const res = {} as Response;
    const next = vi.fn() as unknown as NextFunction;

    requireRole("admin", "store_manager")(req, res, next);
    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0] as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(403);
  });

  it("calls next without error when role matches", () => {
    const req = {
      user: {
        id: "u2",
        email: "mgr@example.com",
        name: "Manager",
        role: "store_manager",
        isActive: true,
      },
    } as Request;
    const res = {} as Response;
    const next = vi.fn() as unknown as NextFunction;

    requireRole("store_manager")(req, res, next);
    expect(next).toHaveBeenCalledWith();
  });
});
