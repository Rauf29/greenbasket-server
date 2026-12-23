import mongoose, { Document, Schema, Types } from "mongoose";

export const USER_ROLES = ["admin", "store_manager", "customer"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface IUser extends Document {
  name: string;
  email: string;
  image?: string;
  role: UserRole;
  isActive: boolean;
  assignedStoreId?: Types.ObjectId | null;
  authUserId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    image: { type: String, trim: true },
    role: { type: String, enum: USER_ROLES, default: "customer", required: true },
    isActive: { type: Boolean, default: true },
    assignedStoreId: { type: Schema.Types.ObjectId, ref: "Store", default: null },
    authUserId: { type: String, index: true, sparse: true },
  },
  { timestamps: true },
);

userSchema.index({ role: 1, isActive: 1 });

export const UserModel = mongoose.models.User || mongoose.model<IUser>("User", userSchema);
