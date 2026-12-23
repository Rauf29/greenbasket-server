import mongoose, { Document, Schema } from "mongoose";

export const SUPPORTED_CURRENCIES = ["BDT", "USD"] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export interface IPlatformSettings extends Document {
  key: string;
  currency: SupportedCurrency;
  currencySymbol: string;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  lowStockThreshold: number;
  updatedAt: Date;
}

const platformSettingsSchema = new Schema<IPlatformSettings>(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    currency: { type: String, enum: SUPPORTED_CURRENCIES, default: "BDT", required: true },
    currencySymbol: { type: String, default: "৳", required: true },
    deliveryFee: { type: Number, default: 60, min: 0, required: true },
    freeDeliveryThreshold: { type: Number, default: 1000, min: 0, required: true },
    lowStockThreshold: { type: Number, default: 10, min: 1, required: true },
  },
  { timestamps: true },
);

export const PlatformSettingsModel =
  mongoose.models.PlatformSettings ||
  mongoose.model<IPlatformSettings>("PlatformSettings", platformSettingsSchema);
