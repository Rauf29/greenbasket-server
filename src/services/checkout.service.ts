import crypto from "node:crypto";
import { Types } from "mongoose";
import Stripe from "stripe";
import { env } from "../config/env";
import { CartModel } from "../models/Cart.model";
import { IDeliveryAddress, IOrderItem, OrderModel, PaymentMethod } from "../models/Order.model";
import { PaymentModel } from "../models/Payment.model";
import { PlatformSettingsModel } from "../models/PlatformSettings.model";
import "../models/Product.model";
import "../models/Store.model";
import { AppError } from "../utils/AppError";
import { reserveInventory } from "./inventory.service";

interface PopulatedProduct {
  _id: Types.ObjectId;
  name: string;
  image: string;
  unit: string;
  price: number;
  discountPrice?: number | null;
  stock: number;
  isAvailable: boolean;
  storeId?: { _id: Types.ObjectId; name: string } | null;
}

export interface StoreOrderPreview {
  storeId: string;
  storeName: string;
  items: IOrderItem[];
  subtotal: number;
  discountTotal: number;
  deliveryFee: number;
  totalAmount: number;
}

export interface CheckoutPreview {
  currency: string;
  currencySymbol: string;
  storeOrders: StoreOrderPreview[];
  subtotal: number;
  discountTotal: number;
  deliveryFee: number;
  totalAmount: number;
}

async function getSettings() {
  const settings = await PlatformSettingsModel.findOne({ key: "default" }).lean();
  return {
    currency: settings?.currency ?? "BDT",
    currencySymbol: settings?.currencySymbol ?? "৳",
    deliveryFee: settings?.deliveryFee ?? 60,
    freeDeliveryThreshold: settings?.freeDeliveryThreshold ?? 1000,
  };
}

export async function previewCheckout(userId: string): Promise<CheckoutPreview> {
  const cart = await CartModel.findOne({ userId: new Types.ObjectId(userId) })
    .populate({
      path: "items.productId",
      select: "name image unit price discountPrice stock isAvailable storeId",
      populate: { path: "storeId", select: "name" },
    })
    .lean();

  if (!cart || !cart.items || cart.items.length === 0) {
    throw new AppError("Your shopping cart is empty", 400, "EMPTY_CART");
  }

  const settings = await getSettings();
  const byStore = new Map<
    string,
    { storeName: string; items: IOrderItem[]; subtotal: number; discountTotal: number }
  >();

  const typedItems = cart.items as Array<{
    productId: unknown;
    storeId: Types.ObjectId;
    quantity: number;
  }>;

  for (const entry of typedItems) {
    const prod = entry.productId as PopulatedProduct | null;
    if (!prod || !prod._id) continue;

    if (!prod.isAvailable || prod.stock < entry.quantity) {
      throw new AppError(
        `Insufficient stock for ${prod.name}. Available: ${prod.stock}`,
        409,
        "INSUFFICIENT_STOCK",
      );
    }

    const hasDiscount =
      typeof prod.discountPrice === "number" &&
      prod.discountPrice > 0 &&
      prod.discountPrice < prod.price;
    const effectivePrice = hasDiscount ? (prod.discountPrice as number) : prod.price;
    const lineTotal = effectivePrice * entry.quantity;
    const lineDiscount = (prod.price - effectivePrice) * entry.quantity;

    const storeId = prod.storeId?._id ? String(prod.storeId._id) : String(entry.storeId);
    const storeName = prod.storeId?.name ?? "GreenBasket Store";

    const group = byStore.get(storeId) ?? {
      storeName,
      items: [],
      subtotal: 0,
      discountTotal: 0,
    };

    group.items.push({
      productId: prod._id,
      name: prod.name,
      image: prod.image,
      unit: prod.unit,
      price: prod.price,
      discountPrice: prod.discountPrice ?? null,
      effectivePrice,
      quantity: entry.quantity,
      lineTotal,
    });
    group.subtotal += lineTotal;
    group.discountTotal += lineDiscount;
    byStore.set(storeId, group);
  }

  const storeOrders: StoreOrderPreview[] = [];
  let grandSubtotal = 0;
  let grandDiscount = 0;
  let grandDeliveryFee = 0;

  for (const [storeId, group] of byStore.entries()) {
    const storeDeliveryFee =
      group.subtotal >= settings.freeDeliveryThreshold ? 0 : settings.deliveryFee;
    const totalAmount = group.subtotal + storeDeliveryFee;

    storeOrders.push({
      storeId,
      storeName: group.storeName,
      items: group.items,
      subtotal: group.subtotal,
      discountTotal: group.discountTotal,
      deliveryFee: storeDeliveryFee,
      totalAmount,
    });

    grandSubtotal += group.subtotal;
    grandDiscount += group.discountTotal;
    grandDeliveryFee += storeDeliveryFee;
  }

  return {
    currency: settings.currency,
    currencySymbol: settings.currencySymbol,
    storeOrders,
    subtotal: grandSubtotal,
    discountTotal: grandDiscount,
    deliveryFee: grandDeliveryFee,
    totalAmount: grandSubtotal + grandDeliveryFee,
  };
}

function generateOrderNumber(): string {
  const random = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `GB-${Date.now().toString().slice(-6)}-${random}`;
}

export async function placeOrder(
  userId: string,
  deliveryAddress: IDeliveryAddress,
  paymentMethod: PaymentMethod,
) {
  const preview = await previewCheckout(userId);

  const stockItems = preview.storeOrders.flatMap((storeOrder) =>
    storeOrder.items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
    })),
  );

  await reserveInventory(stockItems);

  const createdOrders = await OrderModel.insertMany(
    preview.storeOrders.map((storeOrder) => ({
      orderNumber: generateOrderNumber(),
      userId: new Types.ObjectId(userId),
      storeId: new Types.ObjectId(storeOrder.storeId),
      items: storeOrder.items,
      deliveryAddress,
      subtotal: storeOrder.subtotal,
      discountTotal: storeOrder.discountTotal,
      deliveryFee: storeOrder.deliveryFee,
      totalAmount: storeOrder.totalAmount,
      currency: preview.currency,
      paymentMethod,
      paymentStatus: "Unpaid",
      orderStatus: "pending",
      statusHistory: [{ status: "pending", changedAt: new Date() }],
      stockRestored: false,
    })),
  );

  const transactionId = `TXN-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const payment = await PaymentModel.create({
    orderIds: createdOrders.map((order) => order._id),
    userId: new Types.ObjectId(userId),
    transactionId,
    gateway: paymentMethod,
    amount: preview.totalAmount,
    currency: preview.currency,
    status: "Unpaid",
    paidAt: null,
  });

  if (paymentMethod === "COD") {
    await CartModel.updateOne({ userId: new Types.ObjectId(userId) }, { $set: { items: [] } });
    return {
      orders: createdOrders,
      payment,
      checkoutUrl: null,
    };
  }

  if (!env.STRIPE_SECRET_KEY) {
    throw new AppError(
      "Stripe payment is not configured on the server",
      503,
      "PAYMENT_NOT_CONFIGURED",
    );
  }

  const stripe = new Stripe(env.STRIPE_SECRET_KEY);
  const clientBase = env.CLIENT_URL.split(",")[0].trim();

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = preview.storeOrders.flatMap(
    (storeOrder) => [
      ...storeOrder.items.map((item) => ({
        price_data: {
          currency: preview.currency.toLowerCase(),
          product_data: {
            name: `${item.name} (${item.unit}) — ${storeOrder.storeName}`,
          },
          unit_amount: Math.round(item.effectivePrice * 100),
        },
        quantity: item.quantity,
      })),
      ...(storeOrder.deliveryFee > 0
        ? [
            {
              price_data: {
                currency: preview.currency.toLowerCase(),
                product_data: {
                  name: `Delivery Charge — ${storeOrder.storeName}`,
                },
                unit_amount: Math.round(storeOrder.deliveryFee * 100),
              },
              quantity: 1,
            },
          ]
        : []),
    ],
  );

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: lineItems,
    success_url: `${clientBase}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${clientBase}/payment/cancel?session_id={CHECKOUT_SESSION_ID}`,
    metadata: {
      paymentId: String(payment._id),
      userId,
    },
  });

  payment.stripeSessionId = session.id;
  await payment.save();

  return {
    orders: createdOrders,
    payment,
    checkoutUrl: session.url,
  };
}
