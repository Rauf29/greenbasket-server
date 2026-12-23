import { UserRole } from "../models/User.model";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
  assignedStoreId?: string | null;
}

declare module "express-serve-static-core" {
  interface Request {
    requestId?: string;
    user?: AuthenticatedUser;
  }
}

export {};
