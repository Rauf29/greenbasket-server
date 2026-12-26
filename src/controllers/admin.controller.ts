import { NextFunction, Request, Response } from "express";
import mongoose, { Types } from "mongoose";
import { z } from "zod";
import { OrderModel } from "../models/Order.model";
import { PaymentModel, TRANSACTION_STATUSES } from "../models/Payment.model";
import { PlatformSettingsModel, SUPPORTED_CURRENCIES } from "../models/PlatformSettings.model";
import { ProductModel } from "../models/Product.model";
import { StoreModel } from "../models/Store.model";
import { UserModel } from "../models/User.model";
import { executeStripeRefund } from "../services/refund.service";
import { AppError } from "../utils/AppError";
import { ORDER_STATUSES } from "../utils/orderStateMachine";
import { toSlug } from "../utils/slug";

export const createStoreSchema = z.object({
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(3).max(250),
  phone: z.string().trim().max(30).optional(),
  description: z.string().trim().max(500).optional(),
  managerId: z.string().optional(),
});

export const toggleManagerStatusSchema = z.object({
  isActive: z.boolean(),
});

export const updateSettingsSchema = z.object({
  currency: z.enum(SUPPORTED_CURRENCIES).optional(),
  deliveryFee: z.coerce.number().min(0).optional(),
  freeDeliveryThreshold: z.coerce.number().min(0).optional(),
  lowStockThreshold: z.coerce.number().int().min(1).optional(),
});

export async function getAdminOverview(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const [
      userRoleCounts,
      totalStores,
      totalProducts,
      orderStatusCounts,
      revenueAgg,
      ordersByStatusChart,
    ] = await Promise.all([
      UserModel.aggregate([
        { $group: { _id: "$role", count: { $sum: 1 } } },
      ]),
      StoreModel.countDocuments(),
      ProductModel.countDocuments(),
      OrderModel.aggregate([
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            pendingOrders: {
              $sum: { $cond: [{ $eq: ["$orderStatus", "pending"] }, 1, 0] },
            },
            deliveredOrders: {
              $sum: { $cond: [{ $eq: ["$orderStatus", "delivered"] }, 1, 0] },
            },
          },
        },
      ]),
      PaymentModel.aggregate([
        { $match: { status: "Paid" } },
        { $group: { _id: null, totalRevenue: { $sum: "$amount" } } },
      ]),
      OrderModel.aggregate([
        { $group: { _id: "$orderStatus", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
    ]);

    const roleMap = new Map<string, number>();
    for (const row of userRoleCounts as Array<{ _id: string; count: number }>) {
      roleMap.set(row._id, row.count);
    }

    const orderSummary = (orderStatusCounts[0] as {
      totalOrders?: number;
      pendingOrders?: number;
      deliveredOrders?: number;
    }) ?? {};

    const totalRevenue =
      (revenueAgg[0] as { totalRevenue?: number } | undefined)?.totalRevenue ?? 0;

    res.status(200).json({
      success: true,
      data: {
        totalCustomers: roleMap.get("customer") ?? 0,
        totalStoreManagers: roleMap.get("store_manager") ?? 0,
        totalStores,
        totalProducts,
        totalOrders: orderSummary.totalOrders ?? 0,
        pendingOrders: orderSummary.pendingOrders ?? 0,
        deliveredOrders: orderSummary.deliveredOrders ?? 0,
        totalRevenue,
        ordersByStatus: (ordersByStatusChart as Array<{ _id: string; count: number }>).map(
          (row) => ({
            status: row._id,
            count: row.count,
          }),
        ),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listStoreManagers(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const managers = await UserModel.find({ role: "store_manager" })
      .populate("assignedStoreId", "name slug")
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({ success: true, data: managers });
  } catch (err) {
    next(err);
  }
}

export async function updateManagerStatus(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const managerId = String(req.params.id ?? "");
    const { isActive } = req.body as { isActive: boolean };

    if (!Types.ObjectId.isValid(managerId)) {
      throw new AppError("Invalid manager ID", 400, "INVALID_MANAGER_ID");
    }

    const updated = await UserModel.findOneAndUpdate(
      { _id: new Types.ObjectId(managerId), role: "store_manager" },
      { $set: { isActive } },
      { returnDocument: "after" },
    ).lean();

    if (!updated) {
      throw new AppError("Store manager not found", 404, "MANAGER_NOT_FOUND");
    }

    const db = mongoose.connection.getClient().db();
    await db.collection("user").updateOne({ email: updated.email }, { $set: { isActive } });

    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function listAdminStores(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const stores = await StoreModel.find()
      .populate("managerId", "name email isActive")
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json({ success: true, data: stores });
  } catch (err) {
    next(err);
  }
}

export async function createStore(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { name, address, phone, description, managerId } = req.body as {
      name: string;
      address: string;
      phone?: string;
      description?: string;
      managerId?: string;
    };

    const slug = toSlug(name);
    const existing = await StoreModel.findOne({ slug });
    if (existing) {
      throw new AppError("A store with this name already exists", 409, "DUPLICATE_STORE");
    }

    let validManagerId: Types.ObjectId | null = null;
    if (managerId && Types.ObjectId.isValid(managerId)) {
      validManagerId = new Types.ObjectId(managerId);
    }

    const store = await StoreModel.create({
      name,
      slug,
      address,
      phone,
      description,
      managerId: validManagerId,
      isActive: true,
    });

    if (validManagerId) {
      await UserModel.updateOne(
        { _id: validManagerId, role: "store_manager" },
        { $set: { assignedStoreId: store._id } },
      );
    }

    res.status(201).json({ success: true, data: store });
  } catch (err) {
    next(err);
  }
}

export async function listAdminTransactions(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : "";
    const filter: Record<string, unknown> = {};
    if (status && (TRANSACTION_STATUSES as readonly string[]).includes(status)) {
      filter.status = status;
    }

    const transactions = await PaymentModel.find(filter)
      .populate("userId", "name email")
      .populate("orderIds", "orderNumber")
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({ success: true, data: transactions });
  } catch (err) {
    next(err);
  }
}

export async function listAdminOrders(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : "";
    const storeId = typeof req.query.storeId === "string" ? req.query.storeId : "";

    const filter: Record<string, unknown> = {};
    if (status && (ORDER_STATUSES as readonly string[]).includes(status)) {
      filter.orderStatus = status;
    }
    if (storeId && Types.ObjectId.isValid(storeId)) {
      filter.storeId = new Types.ObjectId(storeId);
    }

    const orders = await OrderModel.find(filter)
      .populate("userId", "name email")
      .populate("storeId", "name")
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({ success: true, data: orders });
  } catch (err) {
    next(err);
  }
}

export async function getPlatformSettings(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const settings = await PlatformSettingsModel.findOneAndUpdate(
      { key: "default" },
      { $setOnInsert: { key: "default", currency: "BDT", currencySymbol: "৳" } },
      { upsert: true, returnDocument: "after" },
    ).lean();
    res.status(200).json({ success: true, data: settings });
  } catch (err) {
    next(err);
  }
}

export async function updatePlatformSettings(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = req.body as z.infer<typeof updateSettingsSchema>;
    const updateData: Record<string, unknown> = { ...body };
    if (body.currency) {
      updateData.currencySymbol = body.currency === "USD" ? "$" : "৳";
    }

    const updated = await PlatformSettingsModel.findOneAndUpdate(
      { key: "default" },
      { $set: updateData },
      { upsert: true, returnDocument: "after", runValidators: true },
    ).lean();

    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function listRefundRequests(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const orders = await OrderModel.find({ refundStatus: { $ne: "none" } })
      .populate("userId", "name email")
      .populate("storeId", "name")
      .sort({ updatedAt: -1 })
      .lean();
    res.status(200).json({ success: true, data: orders });
  } catch (err) {
    next(err);
  }
}

export async function approveRefundRequest(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const orderId = String(req.params.orderId ?? "");
    if (!Types.ObjectId.isValid(orderId)) {
      throw new AppError("Invalid order ID", 400, "INVALID_ORDER_ID");
    }

    const order = await OrderModel.findById(orderId);
    if (!order) {
      throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
    }

    const refunded = await executeStripeRefund(order);
    res.status(200).json({ success: true, data: refunded });
  } catch (err) {
    next(err);
  }
}

export async function rejectRefundRequest(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const orderId = String(req.params.orderId ?? "");
    if (!Types.ObjectId.isValid(orderId)) {
      throw new AppError("Invalid order ID", 400, "INVALID_ORDER_ID");
    }

    const updated = await OrderModel.findOneAndUpdate(
      { _id: new Types.ObjectId(orderId), refundStatus: "requested" },
      { $set: { refundStatus: "rejected" } },
      { returnDocument: "after" },
    );

    if (!updated) {
      throw new AppError("Pending refund request not found", 404, "REFUND_REQUEST_NOT_FOUND");
    }

    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}
