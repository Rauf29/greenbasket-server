import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { IDeliveryAddress, IOrderItem, OrderModel, PaymentMethod } from "../models/Order.model";
import "../models/Store.model";
import { placeOrder, previewCheckout } from "../services/checkout.service";
import { restoreInventory } from "../services/inventory.service";
import { AppError } from "../utils/AppError";
import { canCustomerCancelOrder } from "../utils/orderStateMachine";

export async function getCheckoutPreview(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const preview = await previewCheckout(req.user!.id);
    res.status(200).json({ success: true, data: preview });
  } catch (err) {
    next(err);
  }
}

export async function submitCheckout(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { deliveryAddress, paymentMethod } = req.body as {
      deliveryAddress: IDeliveryAddress;
      paymentMethod: PaymentMethod;
    };

    const result = await placeOrder(req.user!.id, deliveryAddress, paymentMethod);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function getCustomerOverview(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = new Types.ObjectId(req.user!.id);
    const [statsAgg, recentOrders] = await Promise.all([
      OrderModel.aggregate([
        { $match: { userId } },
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
            cancelledOrders: {
              $sum: { $cond: [{ $eq: ["$orderStatus", "cancelled"] }, 1, 0] },
            },
          },
        },
      ]),
      OrderModel.find({ userId })
        .populate("storeId", "name slug")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    const stats = (statsAgg[0] as Record<string, number> | undefined) ?? {};
    res.status(200).json({
      success: true,
      data: {
        totalOrders: stats.totalOrders ?? 0,
        pendingOrders: stats.pendingOrders ?? 0,
        completedOrders: stats.completedOrders ?? 0,
        cancelledOrders: stats.cancelledOrders ?? 0,
        recentOrders,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyOrders(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const orders = await OrderModel.find({ userId: new Types.ObjectId(req.user!.id) })
      .populate("storeId", "name slug")
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({ success: true, data: orders });
  } catch (err) {
    next(err);
  }
}

export async function cancelMyOrder(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const orderId = String(req.params.id ?? "");
    if (!Types.ObjectId.isValid(orderId)) {
      throw new AppError("Invalid order ID", 400, "INVALID_ORDER_ID");
    }

    const order = await OrderModel.findOne({
      _id: new Types.ObjectId(orderId),
      userId: new Types.ObjectId(req.user!.id),
    });

    if (!order) {
      throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
    }

    if (!canCustomerCancelOrder(order.orderStatus)) {
      throw new AppError(
        `Order cannot be cancelled when status is ${order.orderStatus}`,
        409,
        "CANNOT_CANCEL_ORDER",
      );
    }

    order.orderStatus = "cancelled";
    order.statusHistory = [
      ...(order.statusHistory ?? []),
      { status: "cancelled", changedAt: new Date() },
    ];
    if (order.paymentMethod === "STRIPE" && order.paymentStatus === "Paid") {
      order.refundStatus = "requested";
    }
    if (!order.stockRestored) {
      await restoreInventory(
        order.items.map((item: IOrderItem) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
      );
      order.stockRestored = true;
    }
    await order.save();

    res.status(200).json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
}
