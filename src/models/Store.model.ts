import mongoose, { Document, Schema, Types } from "mongoose";

export interface IStore extends Document {
  name: string;
  slug: string;
  description?: string;
  address: string;
  phone?: string;
  logo?: string;
  managerId?: Types.ObjectId | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const storeSchema = new Schema<IStore>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true, maxlength: 500 },
    address: { type: String, required: true, trim: true, maxlength: 250 },
    phone: { type: String, trim: true, maxlength: 30 },
    logo: { type: String, trim: true },
    managerId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

storeSchema.index({ managerId: 1 });

export const StoreModel = mongoose.models.Store || mongoose.model<IStore>("Store", storeSchema);
