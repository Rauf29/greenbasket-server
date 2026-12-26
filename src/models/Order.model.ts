import mongoose, { Document, Schema, Types } from "mongoose";
import { ORDER_STATUSES, OrderStatus } from "../utils/orderStateMachine";

export const PAYMENT_METHODS = ["COD", "STRIPE"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ["Paid", "Unpaid", "Refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const REFUND_STATUSES = ["none", "requested", "refunded", "rejected"] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export interface IOrderItem {
  productId: Types.ObjectId;
  name: string;
  image: string;
  unit: string;
  price: number;
  discountPrice?: number | null;
  effectivePrice: number;
  quantity: number;
  lineTotal: number;
}

export interface IDeliveryAddress {
  name: string;
  phone: string;
  address: string;
}

export interface IOrderStatusEvent {
  status: OrderStatus;
  changedAt: Date;
}

export interface IOrder extends Document {
  orderNumber: string;
  userId: Types.ObjectId;
  storeId: Types.ObjectId;
  items: IOrderItem[];
  deliveryAddress: IDeliveryAddress;
  subtotal: number;
  discountTotal: number;
  deliveryFee: number;
  totalAmount: number;
  currency: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  refundStatus: RefundStatus;
  refundId?: string | null;
  orderStatus: OrderStatus;
  statusHistory: IOrderStatusEvent[];
  stockRestored: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    image: { type: String, required: true },
    unit: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    discountPrice: { type: Number, default: null, min: 0 },
    effectivePrice: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const deliveryAddressSchema = new Schema<IDeliveryAddress>(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const statusEventSchema = new Schema<IOrderStatusEvent>(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    changedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false },
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true, index: true },
    items: { type: [orderItemSchema], required: true },
    deliveryAddress: { type: deliveryAddressSchema, required: true },
    subtotal: { type: Number, required: true, min: 0 },
    discountTotal: { type: Number, required: true, min: 0, default: 0 },
    deliveryFee: { type: Number, required: true, min: 0, default: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, default: "BDT" },
    paymentMethod: { type: String, enum: PAYMENT_METHODS, required: true },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "Unpaid", required: true },
    refundStatus: { type: String, enum: REFUND_STATUSES, default: "none", required: true },
    refundId: { type: String, default: null },
    orderStatus: { type: String, enum: ORDER_STATUSES, default: "pending", required: true },
    statusHistory: { type: [statusEventSchema], default: [] },
    stockRestored: { type: Boolean, default: false },
  },
  { timestamps: true },
);

orderSchema.index({ storeId: 1, orderStatus: 1, createdAt: -1 });
orderSchema.index({ userId: 1, createdAt: -1 });

export const OrderModel = mongoose.models.Order || mongoose.model<IOrder>("Order", orderSchema);
