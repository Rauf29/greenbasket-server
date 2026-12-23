import Stripe from "stripe";
import { env } from "../config/env";
import { IOrder, OrderModel } from "../models/Order.model";
import { PaymentModel } from "../models/Payment.model";
import { AppError } from "../utils/AppError";

export async function executeStripeRefund(order: IOrder): Promise<IOrder> {
  if (order.paymentMethod !== "STRIPE" || order.paymentStatus !== "Paid") {
    throw new AppError("Only paid Stripe orders can be refunded", 400, "REFUND_NOT_APPLICABLE");
  }

  if (order.refundStatus === "refunded") {
    return order;
  }

  if (!env.STRIPE_SECRET_KEY) {
    throw new AppError("Stripe is not configured on the server", 503, "PAYMENT_NOT_CONFIGURED");
  }

  const payment = await PaymentModel.findOne({ orderIds: order._id });
  if (!payment?.stripeSessionId) {
    throw new AppError("Stripe session not found for this order", 404, "STRIPE_SESSION_NOT_FOUND");
  }

  const stripe = new Stripe(env.STRIPE_SECRET_KEY);
  const session = await stripe.checkout.sessions.retrieve(payment.stripeSessionId);
  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;

  if (!paymentIntentId) {
    throw new AppError("Stripe payment intent not found", 404, "PAYMENT_INTENT_NOT_FOUND");
  }

  const refund = await stripe.refunds.create({
    payment_intent: paymentIntentId,
    amount: Math.round(order.totalAmount * 100),
  });

  order.paymentStatus = "Refunded";
  order.refundStatus = "refunded";
  order.refundId = refund.id;
  await order.save();

  const remainingPaid = await OrderModel.countDocuments({
    _id: { $in: payment.orderIds },
    paymentStatus: "Paid",
  });
  if (remainingPaid === 0) {
    payment.status = "Refunded";
    await payment.save();
  }

  return order;
}
