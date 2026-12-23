import { fromNodeHeaders } from "better-auth/node";
import { NextFunction, Request, Response } from "express";
import { getAuth } from "../config/auth";
import { UserModel, UserRole } from "../models/User.model";
import { AppError } from "../utils/AppError";

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const session = await getAuth().api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session?.user?.email) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const dbUser = await UserModel.findOne({ email: session.user.email.toLowerCase() }).lean();
    if (!dbUser) {
      throw new AppError("User profile not found", 401, "UNAUTHORIZED");
    }

    if (!dbUser.isActive) {
      throw new AppError(
        "Your account has been deactivated. Please contact support.",
        403,
        "ACCOUNT_INACTIVE",
      );
    }

    req.user = {
      id: String(dbUser._id),
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role,
      isActive: dbUser.isActive,
      assignedStoreId: dbUser.assignedStoreId ? String(dbUser.assignedStoreId) : null,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError("You do not have permission to access this resource", 403, "FORBIDDEN"));
      return;
    }

    next();
  };
}
