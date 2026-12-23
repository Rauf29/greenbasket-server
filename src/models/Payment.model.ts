import mongoose, { Document, Schema, Types } from "mongoose";

export const TRANSACTION_STATUSES = ["Paid", "Unpaid", "Failed", "Cancelled", "Refunded"] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export interface IPayment extends Document {
  orderIds: Types.ObjectId[];
  userId: Types.ObjectId;
  transactionId: string;
  stripeSessionId?: string;
  gateway: "COD" | "STRIPE";
  amount: number;
  currency: string;
  status: TransactionStatus;
  paidAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    orderIds: [{ type: Schema.Types.ObjectId, ref: "Order", required: true }],
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    transactionId: { type: String, required: true, unique: true, index: true },
    stripeSessionId: { type: String, index: true, sparse: true },
    gateway: { type: String, enum: ["COD", "STRIPE"], required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, default: "BDT" },
    status: { type: String, enum: TRANSACTION_STATUSES, default: "Unpaid", required: true },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true },
);

paymentSchema.index({ status: 1, createdAt: -1 });

export const PaymentModel =
  mongoose.models.Payment || mongoose.model<IPayment>("Payment", paymentSchema);
