import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import "../models/Category.model";
import { IOrderItem, OrderModel } from "../models/Order.model";
import { PlatformSettingsModel } from "../models/PlatformSettings.model";
import { ProductModel } from "../models/Product.model";
import { StoreModel } from "../models/Store.model";
import { uploadImageBuffer } from "../services/cloudinary.service";
import { restoreInventory } from "../services/inventory.service";
import { executeStripeRefund } from "../services/refund.service";
import { AppError } from "../utils/AppError";
import {
  canTransitionOrderStatus,
  ORDER_STATUSES,
  OrderStatus,
} from "../utils/orderStateMachine";
import { toSlug } from "../utils/slug";

export const updateOrderStatusSchema = z.object({
  orderStatus: z.enum(ORDER_STATUSES),
});

async function resolveManagerStore(userId: string, assignedStoreId?: string | null) {
  if (assignedStoreId && Types.ObjectId.isValid(assignedStoreId)) {
    const store = await StoreModel.findById(assignedStoreId).lean();
    if (store) return store;
  }

  const byManager = await StoreModel.findOne({ managerId: new Types.ObjectId(userId) }).lean();
  if (!byManager) {
    throw new AppError(
      "No store is assigned to your manager account. Contact Admin.",
      403,
      "STORE_NOT_ASSIGNED",
    );
  }
  return byManager;
}

export async function getManagerOverview(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const store = await resolveManagerStore(req.user!.id, req.user!.assignedStoreId);
    const settings = await PlatformSettingsModel.findOne({ key: "default" }).lean();
    const lowStockThreshold = settings?.lowStockThreshold ?? 10;

    const [productAgg, orderAgg, ordersByStatus] = await Promise.all([
      ProductModel.aggregate([
        { $match: { storeId: store._id } },
        {
          $group: {
            _id: null,
            totalProducts: { $sum: 1 },
            availableProducts: {
              $sum: {
                $cond: [{ $and: [{ $gt: ["$stock", 0] }, { $eq: ["$isAvailable", true] }] }, 1, 0],
              },
            },
            lowStockProducts: {
              $sum: {
                $cond: [
                  { $and: [{ $gt: ["$stock", 0] }, { $lte: ["$stock", lowStockThreshold] }] },
                  1,
                  0,
                ],
              },
            },
            outOfStockProducts: {
              $sum: { $cond: [{ $eq: ["$stock", 0] }, 1, 0] },
            },
          },
        },
      ]),
      OrderModel.aggregate([
        { $match: { storeId: store._id } },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            pendingOrders: {
              $sum: { $cond: [{ $eq: ["$orderStatus", "pending"] }, 1, 0] },
            },
            completedOrders: {
              $sum: { $cond: [{ $eq: ["$orderStatus", "delivered"] }, 1, 0] },
            },
            totalSales: {
              $sum: {
                $cond: [{ $ne: ["$orderStatus", "cancelled"] }, "$totalAmount", 0],
              },
            },
          },
        },
      ]),
      OrderModel.aggregate([
        { $match: { storeId: store._id } },
        { $group: { _id: "$orderStatus", count: { $sum: 1 } } },
      ]),
    ]);

    const pStats = (productAgg[0] as Record<string, number> | undefined) ?? {};
    const oStats = (orderAgg[0] as Record<string, number> | undefined) ?? {};

    res.status(200).json({
      success: true,
      data: {
        store: {
          _id: store._id,
          name: store.name,
          address: store.address,
        },
        totalProducts: pStats.totalProducts ?? 0,
        availableProducts: pStats.availableProducts ?? 0,
        lowStockProducts: pStats.lowStockProducts ?? 0,
        outOfStockProducts: pStats.outOfStockProducts ?? 0,
        totalOrders: oStats.totalOrders ?? 0,
        pendingOrders: oStats.pendingOrders ?? 0,
        completedOrders: oStats.completedOrders ?? 0,
        totalSales: oStats.totalSales ?? 0,
        ordersByStatus: (ordersByStatus as Array<{ _id: string; count: number }>).map((row) => ({
          status: row._id,
          count: row.count,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listManagerProducts(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const store = await resolveManagerStore(req.user!.id, req.user!.assignedStoreId);
    const products = await ProductModel.find({ storeId: store._id })
      .populate("categoryId", "name slug")
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({ success: true, data: products });
  } catch (err) {
    next(err);
  }
}

export async function createManagerProduct(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const store = await resolveManagerStore(req.user!.id, req.user!.assignedStoreId);
    const body = req.body as Record<string, unknown>;

    const name = String(body.name ?? "").trim();
    const description = String(body.description ?? "").trim();
    const categoryId = String(body.categoryId ?? "").trim();
    const unit = String(body.unit ?? "").trim();
    const price = Number(body.price);
    const discountPrice =
      body.discountPrice !== undefined && body.discountPrice !== "" && body.discountPrice !== null
        ? Number(body.discountPrice)
        : null;
    const stock = Number(body.stock ?? 0);
    const isFeatured = body.isFeatured === true || body.isFeatured === "true";

    if (!name || !description || !unit || !Types.ObjectId.isValid(categoryId) || Number.isNaN(price)) {
      throw new AppError("Valid name, description, categoryId, unit, and price are required", 400, "VALIDATION_ERROR");
    }

    let imageUrl = typeof body.image === "string" ? body.image.trim() : "";
    if (req.file?.buffer) {
      imageUrl = await uploadImageBuffer(req.file.buffer);
    }

    if (!imageUrl) {
      throw new AppError("Product image file or image URL is required", 400, "IMAGE_REQUIRED");
    }

    const baseSlug = toSlug(name);
    const uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

    const created = await ProductModel.create({
      name,
      slug: uniqueSlug,
      description,
      image: imageUrl,
      categoryId: new Types.ObjectId(categoryId),
      storeId: store._id,
      unit,
      price,
      discountPrice,
      stock: Math.max(0, stock),
      isFeatured,
      isAvailable: stock > 0,
    });

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function updateManagerProduct(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const store = await resolveManagerStore(req.user!.id, req.user!.assignedStoreId);
    const productId = String(req.params.id ?? "");
    if (!Types.ObjectId.isValid(productId)) {
      throw new AppError("Invalid product ID", 400, "INVALID_PRODUCT_ID");
    }

    const existing = await ProductModel.findOne({
      _id: new Types.ObjectId(productId),
      storeId: store._id,
    });
    if (!existing) {
      throw new AppError("Product not found in your store", 404, "PRODUCT_NOT_FOUND");
    }

    const body = req.body as Record<string, unknown>;
    if (typeof body.name === "string" && body.name.trim()) existing.name = body.name.trim();
    if (typeof body.description === "string" && body.description.trim()) {
      existing.description = body.description.trim();
    }
    if (typeof body.unit === "string" && body.unit.trim()) existing.unit = body.unit.trim();
    if (typeof body.categoryId === "string" && Types.ObjectId.isValid(body.categoryId)) {
      existing.categoryId = new Types.ObjectId(body.categoryId);
    }
    if (body.price !== undefined) existing.price = Number(body.price);
    if (body.discountPrice !== undefined) {
      existing.discountPrice =
        body.discountPrice === "" || body.discountPrice === null
          ? null
          : Number(body.discountPrice);
    }
    if (body.stock !== undefined) {
      existing.stock = Math.max(0, Number(body.stock));
      existing.isAvailable = existing.stock > 0;
    }
    if (typeof body.isFeatured === "boolean") existing.isFeatured = body.isFeatured;
    if (req.file?.buffer) {
      existing.image = await uploadImageBuffer(req.file.buffer);
    } else if (typeof body.image === "string" && body.image.trim()) {
      existing.image = body.image.trim();
    }

    await existing.save();
    res.status(200).json({ success: true, data: existing });
  } catch (err) {
    next(err);
  }
}

export async function deleteManagerProduct(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const store = await resolveManagerStore(req.user!.id, req.user!.assignedStoreId);
    const productId = String(req.params.id ?? "");
    if (!Types.ObjectId.isValid(productId)) {
      throw new AppError("Invalid product ID", 400, "INVALID_PRODUCT_ID");
    }

    const deleted = await ProductModel.findOneAndDelete({
      _id: new Types.ObjectId(productId),
      storeId: store._id,
    });

    if (!deleted) {
      throw new AppError("Product not found in your store", 404, "PRODUCT_NOT_FOUND");
    }

    res.status(200).json({ success: true, message: "Product deleted" });
  } catch (err) {
    next(err);
  }
}

export async function listManagerOrders(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const store = await resolveManagerStore(req.user!.id, req.user!.assignedStoreId);
    const orders = await OrderModel.find({ storeId: store._id })
      .populate("userId", "name email")
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({ success: true, data: orders });
  } catch (err) {
    next(err);
  }
}

export async function updateManagerOrderStatus(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const store = await resolveManagerStore(req.user!.id, req.user!.assignedStoreId);
    const orderId = String(req.params.id ?? "");
    const { orderStatus } = req.body as { orderStatus: OrderStatus };

    if (!Types.ObjectId.isValid(orderId)) {
      throw new AppError("Invalid order ID", 400, "INVALID_ORDER_ID");
    }

    const order = await OrderModel.findOne({
      _id: new Types.ObjectId(orderId),
      storeId: store._id,
    });
    if (!order) {
      throw new AppError("Order not found in your store", 404, "ORDER_NOT_FOUND");
    }

    if (!canTransitionOrderStatus(order.orderStatus, orderStatus)) {
      throw new AppError(
        `Cannot transition order from ${order.orderStatus} to ${orderStatus}`,
        409,
        "INVALID_STATUS_TRANSITION",
      );
    }

    order.orderStatus = orderStatus;
    order.statusHistory = [
      ...(order.statusHistory ?? []),
      { status: orderStatus, changedAt: new Date() },
    ];
    if (orderStatus === "delivered" && order.paymentMethod === "COD") {
      order.paymentStatus = "Paid";
    }
    if (orderStatus === "cancelled" && !order.stockRestored) {
      await restoreInventory(
        order.items.map((item: IOrderItem) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
      );
      order.stockRestored = true;
    }

    await order.save();
    if (
      orderStatus === "cancelled" &&
      order.paymentMethod === "STRIPE" &&
      order.paymentStatus === "Paid"
    ) {
      await executeStripeRefund(order);
    }

    res.status(200).json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
}
