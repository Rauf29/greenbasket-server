import mongoose, { Document, Schema, Types } from "mongoose";

export interface IMessage extends Document {
  storeId: Types.ObjectId;
  senderId: Types.ObjectId;
  senderRole: "admin" | "store_manager";
  orderNumber?: string;
  message: string;
  readByAdmin: boolean;
  readByManager: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const messageSchema = new Schema<IMessage>(
  {
    storeId: {
      type: Schema.Types.ObjectId,
      ref: "Store",
      required: true,
      index: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    senderRole: {
      type: String,
      enum: ["admin", "store_manager"],
      required: true,
    },
    orderNumber: {
      type: String,
      trim: true,
      maxlength: 60,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    readByAdmin: {
      type: Boolean,
      default: false,
    },
    readByManager: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  },
);

messageSchema.index({ storeId: 1, createdAt: 1 });

export const MessageModel =
  mongoose.models.Message || mongoose.model<IMessage>("Message", messageSchema);
