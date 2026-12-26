import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import Stripe from "stripe";
import { env } from "../config/env";
import { CartModel } from "../models/Cart.model";
import { IOrderItem, OrderModel } from "../models/Order.model";
import { PaymentModel } from "../models/Payment.model";
import { restoreInventory } from "../services/inventory.service";
import { AppError } from "../utils/AppError";

export async function confirmStripeSession(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { sessionId } = req.body as { sessionId?: string };
    if (!sessionId) {
      throw new AppError("Stripe sessionId is required", 400, "MISSING_SESSION_ID");
    }
    if (!env.STRIPE_SECRET_KEY) {
      throw new AppError("Stripe is not configured", 503, "PAYMENT_NOT_CONFIGURED");
    }

    const stripe = new Stripe(env.STRIPE_SECRET_KEY);
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== "paid") {
      throw new AppError("Payment has not been completed", 409, "PAYMENT_NOT_PAID");
    }

    const payment = await PaymentModel.findOne({
      stripeSessionId: sessionId,
      userId: new Types.ObjectId(req.user!.id),
    });

    if (!payment) {
      throw new AppError("Payment record not found", 404, "PAYMENT_NOT_FOUND");
    }

    if (payment.status !== "Paid") {
      payment.status = "Paid";
      payment.paidAt = new Date();
      await payment.save();

      await OrderModel.updateMany(
        { _id: { $in: payment.orderIds } },
        { $set: { paymentStatus: "Paid", orderStatus: "confirmed" } },
      );

      await CartModel.updateOne(
        { userId: new Types.ObjectId(req.user!.id) },
        { $set: { items: [] } },
      );
    }

    res.status(200).json({ success: true, data: payment });
  } catch (err) {
    next(err);
  }
}

async function handleUnpaidSessionTermination(
  userId: string,
  sessionId: string,
  targetStatus: "Cancelled" | "Failed",
) {
  const payment = await PaymentModel.findOne({
    stripeSessionId: sessionId,
    userId: new Types.ObjectId(userId),
  });

  if (!payment) {
    throw new AppError("Payment record not found", 404, "PAYMENT_NOT_FOUND");
  }

  if (payment.status === "Paid") {
    return payment;
  }

  payment.status = targetStatus;
  await payment.save();

  const orders = await OrderModel.find({ _id: { $in: payment.orderIds } });
  for (const order of orders) {
    if (order.orderStatus !== "cancelled") {
      order.orderStatus = "cancelled";
      order.statusHistory = [
        ...(order.statusHistory ?? []),
        { status: "cancelled", changedAt: new Date() },
      ];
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
    }
  }

  return payment;
}

export async function cancelStripeSession(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { sessionId } = req.body as { sessionId?: string };
    if (!sessionId) {
      throw new AppError("Stripe sessionId is required", 400, "MISSING_SESSION_ID");
    }

    const payment = await handleUnpaidSessionTermination(req.user!.id, sessionId, "Cancelled");
    res.status(200).json({ success: true, data: payment });
  } catch (err) {
    next(err);
  }
}

export async function failStripeSession(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { sessionId } = req.body as { sessionId?: string };
    if (!sessionId) {
      throw new AppError("Stripe sessionId is required", 400, "MISSING_SESSION_ID");
    }

    const payment = await handleUnpaidSessionTermination(req.user!.id, sessionId, "Failed");
    res.status(200).json({ success: true, data: payment });
  } catch (err) {
    next(err);
  }
}
