import { Types } from "mongoose";
import { ProductModel } from "../models/Product.model";
import { AppError } from "../utils/AppError";

export interface StockAdjustmentItem {
  productId: Types.ObjectId | string;
  quantity: number;
}

/**
 * Atomically decrements stock for each ordered item.
 * Rolls back already-decremented items if any item lacks sufficient stock.
 */
export async function reserveInventory(items: StockAdjustmentItem[]): Promise<void> {
  const reserved: StockAdjustmentItem[] = [];

  try {
    for (const item of items) {
      const updated = await ProductModel.findOneAndUpdate(
        {
          _id: item.productId,
          stock: { $gte: item.quantity },
          isAvailable: true,
        },
        { $inc: { stock: -item.quantity } },
        { new: true },
      );

      if (!updated) {
        throw new AppError(
          `Insufficient stock or unavailable product: ${String(item.productId)}`,
          409,
          "INSUFFICIENT_STOCK",
        );
      }

      if (updated.stock === 0) {
        await ProductModel.updateOne({ _id: updated._id }, { $set: { isAvailable: false } });
      }

      reserved.push(item);
    }
  } catch (err) {
    if (reserved.length > 0) {
      await restoreInventory(reserved);
    }
    throw err;
  }
}

/**
 * Restores stock when an order is cancelled or payment fails.
 */
export async function restoreInventory(items: StockAdjustmentItem[]): Promise<void> {
  for (const item of items) {
    await ProductModel.updateOne(
      { _id: item.productId },
      {
        $inc: { stock: item.quantity },
        $set: { isAvailable: true },
      },
    );
  }
}
