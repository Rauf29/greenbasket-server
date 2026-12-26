// src/app.ts
import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express from "express";
import helmet from "helmet";

// src/config/auth.ts
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware } from "better-auth/api";
import mongoose2 from "mongoose";
import nodemailer from "nodemailer";

// src/models/User.model.ts
import mongoose, { Schema } from "mongoose";
var USER_ROLES = ["admin", "store_manager", "customer"];
var userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    image: { type: String, trim: true },
    role: { type: String, enum: USER_ROLES, default: "customer", required: true },
    isActive: { type: Boolean, default: true },
    assignedStoreId: { type: Schema.Types.ObjectId, ref: "Store", default: null },
    authUserId: { type: String, index: true, sparse: true }
  },
  { timestamps: true }
);
userSchema.index({ role: 1, isActive: 1 });
var UserModel = mongoose.models.User || mongoose.model("User", userSchema);

// src/validators/auth.validator.ts
import { z } from "zod";
var PUBLIC_SIGNUP_ROLES = ["customer", "store_manager"];
var passwordPolicySchema = z.string().min(6, "Password must be at least 6 characters long").regex(/[A-Z]/, "Password must contain at least one uppercase letter").regex(/[a-z]/, "Password must contain at least one lowercase letter");
var publicSignupSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.string().trim().email("Valid email is required"),
  password: passwordPolicySchema,
  image: z.string().url("Photo URL must be a valid URL").optional().or(z.literal("")),
  role: z.enum(PUBLIC_SIGNUP_ROLES).default("customer")
});
function validatePasswordPolicy(password) {
  const result = passwordPolicySchema.safeParse(password);
  if (result.success) {
    return { valid: true };
  }
  return { valid: false, message: result.error.issues[0]?.message ?? "Invalid password" };
}
function isAllowedPublicRole(role) {
  return role === void 0 || role === "customer" || role === "store_manager";
}

// src/config/env.ts
import "dotenv/config";
import { z as z2 } from "zod";
var envSchema = z2.object({
  NODE_ENV: z2.enum(["development", "test", "production"]).default("development"),
  PORT: z2.coerce.number().int().positive().default(5050),
  CLIENT_URL: z2.string().url().default("http://localhost:3000"),
  MONGODB_URI: z2.string().min(1).optional(),
  BETTER_AUTH_SECRET: z2.string().min(32).optional(),
  BETTER_AUTH_URL: z2.string().url().optional(),
  GOOGLE_CLIENT_ID: z2.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z2.string().min(1).optional(),
  CLOUDINARY_CLOUD_NAME: z2.string().min(1).optional(),
  CLOUDINARY_API_KEY: z2.string().min(1).optional(),
  CLOUDINARY_API_SECRET: z2.string().min(1).optional(),
  GEMINI_API_KEY: z2.string().min(1).optional(),
  STRIPE_SECRET_KEY: z2.string().min(1).optional(),
  SMTP_USER: z2.string().email().optional(),
  SMTP_PASS: z2.string().min(1).optional()
});
function parseServerEnv(raw = process.env) {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const invalidKeys = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid server environment configuration for keys: ${invalidKeys}`);
  }
  if (result.data.NODE_ENV === "production") {
    const requiredInProd = [
      "MONGODB_URI",
      "BETTER_AUTH_SECRET",
      "BETTER_AUTH_URL"
    ];
    const missing = requiredInProd.filter((key) => !result.data[key]);
    if (missing.length > 0) {
      throw new Error(`Missing required production environment keys: ${missing.join(", ")}`);
    }
  }
  return result.data;
}
var env = parseServerEnv();

// src/config/auth.ts
function buildTrustedOrigins() {
  return env.CLIENT_URL.split(",").map((origin) => origin.trim()).filter(Boolean);
}
function createAuthInstance() {
  const db = mongoose2.connection.getClient().db();
  const isProd = env.NODE_ENV === "production";
  return betterAuth({
    database: mongodbAdapter(db),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL ?? `http://localhost:${env.PORT}`,
    trustedOrigins: buildTrustedOrigins(),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
      async sendResetPassword({ user, url }) {
        if (env.SMTP_USER && env.SMTP_PASS) {
          const transporter = nodemailer.createTransport({
            service: "gmail",
            auth: {
              user: env.SMTP_USER.trim(),
              pass: env.SMTP_PASS.replace(/\s+/g, "")
            }
          });
          const safeName = (user.name || "Customer").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
          await transporter.sendMail({
            from: `"GreenBasket" <${env.SMTP_USER.trim()}>`,
            to: user.email,
            subject: "Reset your GreenBasket password",
            text: `Hi ${user.name || "Customer"},

Reset your GreenBasket password using this link:
${url}

If you did not request this, you can ignore this email.`,
            html: `
              <div style="background:#F7F8F5;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1B241E;">
                <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #DDE3DC;border-radius:12px;overflow:hidden;">
                  <div style="background:#E5EFE6;padding:20px 24px;border-bottom:1px solid #DDE3DC;">
                    <span style="font-size:20px;font-weight:700;color:#1F5C3A;">GreenBasket</span>
                  </div>
                  <div style="padding:24px;">
                    <h2 style="margin:0 0 12px;font-size:20px;color:#1B241E;">Reset your password</h2>
                    <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#56635A;">
                      Hi ${safeName}, we received a request to reset the password for your GreenBasket account. Click the button below to choose a new password.
                    </p>
                    <p style="margin:24px 0;">
                      <a href="${url}" style="display:inline-block;background:#1F5C3A;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:15px;padding:12px 24px;border-radius:8px;">
                        Reset Password
                      </a>
                    </p>
                    <p style="margin:0 0 8px;font-size:13px;color:#56635A;">
                      If the button doesn't work, copy and paste this link into your browser:
                    </p>
                    <p style="margin:0 0 20px;font-size:12px;word-break:break-all;color:#1F5C3A;">
                      <a href="${url}" style="color:#1F5C3A;">${url}</a>
                    </p>
                    <hr style="border:none;border-top:1px solid #DDE3DC;margin:20px 0;" />
                    <p style="margin:0;font-size:12px;color:#56635A;">
                      If you didn't request a password reset, you can safely ignore this email.
                    </p>
                  </div>
                </div>
              </div>
            `
          });
          return;
        }
        console.info(`[GreenBasket Auth] Password reset link for ${user.email}: ${url}`);
      }
    },
    ...env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? {
      socialProviders: {
        google: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET
        }
      }
    } : {},
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "customer",
          input: true
        },
        isActive: {
          type: "boolean",
          required: false,
          defaultValue: true,
          input: false
        },
        assignedStoreId: {
          type: "string",
          required: false,
          input: false
        }
      }
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email") {
          return;
        }
        const body = ctx.body ?? {};
        const password = typeof body.password === "string" ? body.password : "";
        const pwdCheck = validatePasswordPolicy(password);
        if (!pwdCheck.valid) {
          throw new APIError("BAD_REQUEST", {
            message: pwdCheck.message ?? "Password does not meet policy requirements"
          });
        }
        if (!isAllowedPublicRole(body.role)) {
          throw new APIError("BAD_REQUEST", {
            message: "Public registration only allows customer or store_manager roles"
          });
        }
      })
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            const rawRole = user.role;
            const safeRole = rawRole === "store_manager" ? "store_manager" : "customer";
            await UserModel.findOneAndUpdate(
              { email: user.email.toLowerCase() },
              {
                $setOnInsert: {
                  name: user.name,
                  email: user.email.toLowerCase(),
                  image: user.image ?? void 0,
                  role: safeRole,
                  isActive: true,
                  authUserId: user.id
                }
              },
              { upsert: true, new: true }
            );
          }
        }
      }
    },
    advanced: {
      defaultCookieAttributes: {
        sameSite: isProd ? "none" : "lax",
        secure: isProd,
        httpOnly: true
      }
    }
  });
}
var cachedAuth = null;
function getAuth() {
  if (!cachedAuth) {
    cachedAuth = createAuthInstance();
  }
  return cachedAuth;
}

// src/config/db.ts
import mongoose3 from "mongoose";
async function connectDatabase() {
  if (!env.MONGODB_URI) {
    if (env.NODE_ENV === "production") {
      throw new Error("MONGODB_URI is required in production");
    }
    console.warn("[db] MONGODB_URI not set; skipping MongoDB connection in non-production");
    return;
  }
  if (mongoose3.connection.readyState === 1) {
    return;
  }
  await mongoose3.connect(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 5e3
  });
  console.log("[db] Connected to MongoDB");
}
function isDatabaseReady() {
  return mongoose3.connection.readyState === 1;
}

// src/middleware/errorHandler.ts
import { ZodError } from "zod";

// src/utils/AppError.ts
var AppError = class _AppError extends Error {
  statusCode;
  code;
  isOperational;
  details;
  constructor(message, statusCode = 500, code = "INTERNAL_ERROR", details, isOperational = true) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = isOperational;
    Object.setPrototypeOf(this, _AppError.prototype);
  }
};

// src/middleware/errorHandler.ts
function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, "NOT_FOUND"));
}
function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details
      },
      requestId: req.requestId
    });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: err.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message
        }))
      },
      requestId: req.requestId
    });
    return;
  }
  if (process.env.NODE_ENV !== "test") {
    console.error("[error]", { requestId: req.requestId, err });
  }
  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred"
    },
    requestId: req.requestId
  });
}

// src/middleware/requestId.ts
import crypto from "node:crypto";
var SAFE_REQUEST_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;
function requestIdMiddleware(req, res, next) {
  const incoming = req.header("x-request-id");
  const requestId = incoming && SAFE_REQUEST_ID_REGEX.test(incoming) ? incoming : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader("x-request-id", requestId);
  next();
}

// src/middleware/requestLogger.ts
function requestLogger(req, res, next) {
  const start = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - start;
    if (process.env.NODE_ENV !== "test") {
      console.log(
        JSON.stringify({
          level: "info",
          requestId: req.requestId,
          method: req.method,
          path: req.originalUrl,
          statusCode: res.statusCode,
          durationMs
        })
      );
    }
  });
  next();
}

// src/routes/admin.routes.ts
import { Router } from "express";

// src/controllers/admin.controller.ts
import mongoose9, { Types as Types6 } from "mongoose";
import { z as z3 } from "zod";

// src/models/Order.model.ts
import mongoose4, { Schema as Schema2 } from "mongoose";

// src/utils/orderStateMachine.ts
var ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "ready_for_delivery",
  "out_for_delivery",
  "delivered",
  "cancelled"
];
var ALLOWED_TRANSITIONS = {
  pending: ["confirmed", "processing", "cancelled"],
  confirmed: ["processing", "ready_for_delivery", "cancelled"],
  processing: ["ready_for_delivery", "cancelled"],
  ready_for_delivery: ["out_for_delivery", "cancelled"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: []
};
function canTransitionOrderStatus(from, to) {
  return ALLOWED_TRANSITIONS[from].includes(to);
}
function canCustomerCancelOrder(status) {
  return status === "pending" || status === "confirmed";
}

// src/models/Order.model.ts
var PAYMENT_METHODS = ["COD", "STRIPE"];
var PAYMENT_STATUSES = ["Paid", "Unpaid", "Refunded"];
var REFUND_STATUSES = ["none", "requested", "refunded", "rejected"];
var orderItemSchema = new Schema2(
  {
    productId: { type: Schema2.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    image: { type: String, required: true },
    unit: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    discountPrice: { type: Number, default: null, min: 0 },
    effectivePrice: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);
var deliveryAddressSchema = new Schema2(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true }
  },
  { _id: false }
);
var statusEventSchema = new Schema2(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    changedAt: { type: Date, required: true, default: Date.now }
  },
  { _id: false }
);
var orderSchema = new Schema2(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema2.Types.ObjectId, ref: "User", required: true, index: true },
    storeId: { type: Schema2.Types.ObjectId, ref: "Store", required: true, index: true },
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
    stockRestored: { type: Boolean, default: false }
  },
  { timestamps: true }
);
orderSchema.index({ storeId: 1, orderStatus: 1, createdAt: -1 });
orderSchema.index({ userId: 1, createdAt: -1 });
var OrderModel = mongoose4.models.Order || mongoose4.model("Order", orderSchema);

// src/models/Payment.model.ts
import mongoose5, { Schema as Schema3 } from "mongoose";
var TRANSACTION_STATUSES = ["Paid", "Unpaid", "Failed", "Cancelled", "Refunded"];
var paymentSchema = new Schema3(
  {
    orderIds: [{ type: Schema3.Types.ObjectId, ref: "Order", required: true }],
    userId: { type: Schema3.Types.ObjectId, ref: "User", required: true, index: true },
    transactionId: { type: String, required: true, unique: true, index: true },
    stripeSessionId: { type: String, index: true, sparse: true },
    gateway: { type: String, enum: ["COD", "STRIPE"], required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, default: "BDT" },
    status: { type: String, enum: TRANSACTION_STATUSES, default: "Unpaid", required: true },
    paidAt: { type: Date, default: null }
  },
  { timestamps: true }
);
paymentSchema.index({ status: 1, createdAt: -1 });
var PaymentModel = mongoose5.models.Payment || mongoose5.model("Payment", paymentSchema);

// src/models/PlatformSettings.model.ts
import mongoose6, { Schema as Schema4 } from "mongoose";
var SUPPORTED_CURRENCIES = ["BDT", "USD"];
var platformSettingsSchema = new Schema4(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    currency: { type: String, enum: SUPPORTED_CURRENCIES, default: "BDT", required: true },
    currencySymbol: { type: String, default: "\u09F3", required: true },
    deliveryFee: { type: Number, default: 60, min: 0, required: true },
    freeDeliveryThreshold: { type: Number, default: 1e3, min: 0, required: true },
    lowStockThreshold: { type: Number, default: 10, min: 1, required: true }
  },
  { timestamps: true }
);
var PlatformSettingsModel = mongoose6.models.PlatformSettings || mongoose6.model("PlatformSettings", platformSettingsSchema);

// src/models/Product.model.ts
import mongoose7, { Schema as Schema5 } from "mongoose";
var productSchema = new Schema5(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, required: true, trim: true, maxlength: 2e3 },
    image: { type: String, required: true, trim: true },
    categoryId: { type: Schema5.Types.ObjectId, ref: "Category", required: true, index: true },
    storeId: { type: Schema5.Types.ObjectId, ref: "Store", required: true, index: true },
    unit: { type: String, required: true, trim: true, maxlength: 40 },
    price: { type: Number, required: true, min: 0 },
    discountPrice: {
      type: Number,
      default: null,
      min: 0
    },
    stock: { type: Number, required: true, min: 0, default: 0 },
    isFeatured: { type: Boolean, default: false, index: true },
    isAvailable: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);
productSchema.pre("validate", function() {
  if (this.discountPrice !== null && this.discountPrice !== void 0 && this.discountPrice >= this.price) {
    this.invalidate("discountPrice", "discountPrice must be strictly less than regular price");
  }
});
productSchema.index({ name: "text", description: "text", unit: "text" });
productSchema.index({ storeId: 1, categoryId: 1, isAvailable: 1 });
var ProductModel = mongoose7.models.Product || mongoose7.model("Product", productSchema);

// src/models/Store.model.ts
import mongoose8, { Schema as Schema6 } from "mongoose";
var storeSchema = new Schema6(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true, maxlength: 500 },
    address: { type: String, required: true, trim: true, maxlength: 250 },
    phone: { type: String, trim: true, maxlength: 30 },
    logo: { type: String, trim: true },
    managerId: { type: Schema6.Types.ObjectId, ref: "User", default: null },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);
storeSchema.index({ managerId: 1 });
var StoreModel = mongoose8.models.Store || mongoose8.model("Store", storeSchema);

// src/services/refund.service.ts
import Stripe from "stripe";
async function executeStripeRefund(order) {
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
  const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (!paymentIntentId) {
    throw new AppError("Stripe payment intent not found", 404, "PAYMENT_INTENT_NOT_FOUND");
  }
  const refund = await stripe.refunds.create({
    payment_intent: paymentIntentId,
    amount: Math.round(order.totalAmount * 100)
  });
  order.paymentStatus = "Refunded";
  order.refundStatus = "refunded";
  order.refundId = refund.id;
  await order.save();
  const remainingPaid = await OrderModel.countDocuments({
    _id: { $in: payment.orderIds },
    paymentStatus: "Paid"
  });
  if (remainingPaid === 0) {
    payment.status = "Refunded";
    await payment.save();
  }
  return order;
}

// src/utils/slug.ts
function toSlug(input) {
  return input.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

// src/controllers/admin.controller.ts
var createStoreSchema = z3.object({
  name: z3.string().trim().min(2).max(120),
  address: z3.string().trim().min(3).max(250),
  phone: z3.string().trim().max(30).optional(),
  description: z3.string().trim().max(500).optional(),
  managerId: z3.string().optional()
});
var toggleManagerStatusSchema = z3.object({
  isActive: z3.boolean()
});
var updateSettingsSchema = z3.object({
  currency: z3.enum(SUPPORTED_CURRENCIES).optional(),
  deliveryFee: z3.coerce.number().min(0).optional(),
  freeDeliveryThreshold: z3.coerce.number().min(0).optional(),
  lowStockThreshold: z3.coerce.number().int().min(1).optional()
});
async function getAdminOverview(_req, res, next) {
  try {
    const [
      userRoleCounts,
      totalStores,
      totalProducts,
      orderStatusCounts,
      revenueAgg,
      ordersByStatusChart
    ] = await Promise.all([
      UserModel.aggregate([
        { $group: { _id: "$role", count: { $sum: 1 } } }
      ]),
      StoreModel.countDocuments(),
      ProductModel.countDocuments(),
      OrderModel.aggregate([
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            pendingOrders: {
              $sum: { $cond: [{ $eq: ["$orderStatus", "pending"] }, 1, 0] }
            },
            deliveredOrders: {
              $sum: { $cond: [{ $eq: ["$orderStatus", "delivered"] }, 1, 0] }
            }
          }
        }
      ]),
      PaymentModel.aggregate([
        { $match: { status: "Paid" } },
        { $group: { _id: null, totalRevenue: { $sum: "$amount" } } }
      ]),
      OrderModel.aggregate([
        { $group: { _id: "$orderStatus", count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ])
    ]);
    const roleMap = /* @__PURE__ */ new Map();
    for (const row of userRoleCounts) {
      roleMap.set(row._id, row.count);
    }
    const orderSummary = orderStatusCounts[0] ?? {};
    const totalRevenue = revenueAgg[0]?.totalRevenue ?? 0;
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
        ordersByStatus: ordersByStatusChart.map(
          (row) => ({
            status: row._id,
            count: row.count
          })
        )
      }
    });
  } catch (err) {
    next(err);
  }
}
async function listStoreManagers(_req, res, next) {
  try {
    const managers = await UserModel.find({ role: "store_manager" }).populate("assignedStoreId", "name slug").sort({ createdAt: -1 }).lean();
    res.status(200).json({ success: true, data: managers });
  } catch (err) {
    next(err);
  }
}
async function updateManagerStatus(req, res, next) {
  try {
    const managerId = String(req.params.id ?? "");
    const { isActive } = req.body;
    if (!Types6.ObjectId.isValid(managerId)) {
      throw new AppError("Invalid manager ID", 400, "INVALID_MANAGER_ID");
    }
    const updated = await UserModel.findOneAndUpdate(
      { _id: new Types6.ObjectId(managerId), role: "store_manager" },
      { $set: { isActive } },
      { returnDocument: "after" }
    ).lean();
    if (!updated) {
      throw new AppError("Store manager not found", 404, "MANAGER_NOT_FOUND");
    }
    const db = mongoose9.connection.getClient().db();
    await db.collection("user").updateOne({ email: updated.email }, { $set: { isActive } });
    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}
async function listAdminStores(_req, res, next) {
  try {
    const stores = await StoreModel.find().populate("managerId", "name email isActive").sort({ createdAt: -1 }).lean();
    res.status(200).json({ success: true, data: stores });
  } catch (err) {
    next(err);
  }
}
async function createStore(req, res, next) {
  try {
    const { name, address, phone, description, managerId } = req.body;
    const slug = toSlug(name);
    const existing = await StoreModel.findOne({ slug });
    if (existing) {
      throw new AppError("A store with this name already exists", 409, "DUPLICATE_STORE");
    }
    let validManagerId = null;
    if (managerId && Types6.ObjectId.isValid(managerId)) {
      validManagerId = new Types6.ObjectId(managerId);
    }
    const store = await StoreModel.create({
      name,
      slug,
      address,
      phone,
      description,
      managerId: validManagerId,
      isActive: true
    });
    if (validManagerId) {
      await UserModel.updateOne(
        { _id: validManagerId, role: "store_manager" },
        { $set: { assignedStoreId: store._id } }
      );
    }
    res.status(201).json({ success: true, data: store });
  } catch (err) {
    next(err);
  }
}
async function listAdminTransactions(req, res, next) {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : "";
    const filter = {};
    if (status && TRANSACTION_STATUSES.includes(status)) {
      filter.status = status;
    }
    const transactions = await PaymentModel.find(filter).populate("userId", "name email").populate("orderIds", "orderNumber").sort({ createdAt: -1 }).lean();
    res.status(200).json({ success: true, data: transactions });
  } catch (err) {
    next(err);
  }
}
async function listAdminOrders(req, res, next) {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : "";
    const storeId = typeof req.query.storeId === "string" ? req.query.storeId : "";
    const filter = {};
    if (status && ORDER_STATUSES.includes(status)) {
      filter.orderStatus = status;
    }
    if (storeId && Types6.ObjectId.isValid(storeId)) {
      filter.storeId = new Types6.ObjectId(storeId);
    }
    const orders = await OrderModel.find(filter).populate("userId", "name email").populate("storeId", "name").sort({ createdAt: -1 }).lean();
    res.status(200).json({ success: true, data: orders });
  } catch (err) {
    next(err);
  }
}
async function getPlatformSettings(_req, res, next) {
  try {
    const settings = await PlatformSettingsModel.findOneAndUpdate(
      { key: "default" },
      { $setOnInsert: { key: "default", currency: "BDT", currencySymbol: "\u09F3" } },
      { upsert: true, returnDocument: "after" }
    ).lean();
    res.status(200).json({ success: true, data: settings });
  } catch (err) {
    next(err);
  }
}
async function updatePlatformSettings(req, res, next) {
  try {
    const body = req.body;
    const updateData = { ...body };
    if (body.currency) {
      updateData.currencySymbol = body.currency === "USD" ? "$" : "\u09F3";
    }
    const updated = await PlatformSettingsModel.findOneAndUpdate(
      { key: "default" },
      { $set: updateData },
      { upsert: true, returnDocument: "after", runValidators: true }
    ).lean();
    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}
async function listRefundRequests(_req, res, next) {
  try {
    const orders = await OrderModel.find({ refundStatus: { $ne: "none" } }).populate("userId", "name email").populate("storeId", "name").sort({ updatedAt: -1 }).lean();
    res.status(200).json({ success: true, data: orders });
  } catch (err) {
    next(err);
  }
}
async function approveRefundRequest(req, res, next) {
  try {
    const orderId = String(req.params.orderId ?? "");
    if (!Types6.ObjectId.isValid(orderId)) {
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
async function rejectRefundRequest(req, res, next) {
  try {
    const orderId = String(req.params.orderId ?? "");
    if (!Types6.ObjectId.isValid(orderId)) {
      throw new AppError("Invalid order ID", 400, "INVALID_ORDER_ID");
    }
    const updated = await OrderModel.findOneAndUpdate(
      { _id: new Types6.ObjectId(orderId), refundStatus: "requested" },
      { $set: { refundStatus: "rejected" } },
      { returnDocument: "after" }
    );
    if (!updated) {
      throw new AppError("Pending refund request not found", 404, "REFUND_REQUEST_NOT_FOUND");
    }
    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

// src/middleware/requireAuth.ts
import { fromNodeHeaders } from "better-auth/node";
async function requireAuth(req, _res, next) {
  try {
    const session = await getAuth().api.getSession({
      headers: fromNodeHeaders(req.headers)
    });
    if (!session?.user?.email) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }
    const dbUser = await UserModel.findOne({ email: session.user.email.toLowerCase() }).lean();
    if (!dbUser) {
      throw new AppError("User profile not found", 401, "UNAUTHORIZED");
    }
    if (!dbUser.isActive) {
      throw new AppError(
        "Your account has been deactivated. Please contact support.",
        403,
        "ACCOUNT_INACTIVE"
      );
    }
    req.user = {
      id: String(dbUser._id),
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role,
      isActive: dbUser.isActive,
      assignedStoreId: dbUser.assignedStoreId ? String(dbUser.assignedStoreId) : null
    };
    next();
  } catch (err) {
    next(err);
  }
}
function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError("You do not have permission to access this resource", 403, "FORBIDDEN"));
      return;
    }
    next();
  };
}

// src/middleware/validateRequest.ts
function validateRequest(schemas) {
  return (req, _res, next) => {
    try {
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

// src/routes/admin.routes.ts
var router = Router();
router.use(requireAuth, requireRole("admin"));
router.get("/overview", getAdminOverview);
router.get("/managers", listStoreManagers);
router.patch(
  "/managers/:id/status",
  validateRequest({ body: toggleManagerStatusSchema }),
  updateManagerStatus
);
router.get("/stores", listAdminStores);
router.post("/stores", validateRequest({ body: createStoreSchema }), createStore);
router.get("/orders", listAdminOrders);
router.get("/transactions", listAdminTransactions);
router.get("/refunds", listRefundRequests);
router.post("/refunds/:orderId/approve", approveRefundRequest);
router.post("/refunds/:orderId/reject", rejectRefundRequest);
router.get("/settings", getPlatformSettings);
router.patch("/settings", validateRequest({ body: updateSettingsSchema }), updatePlatformSettings);
var adminRoutes = router;

// src/routes/ai.routes.ts
import { Router as Router2 } from "express";

// src/controllers/ai.controller.ts
import { z as z4 } from "zod";

// src/models/Category.model.ts
import mongoose10, { Schema as Schema7 } from "mongoose";
var categorySchema = new Schema7(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    image: { type: String, trim: true },
    description: { type: String, trim: true, maxlength: 300 },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);
var CategoryModel = mongoose10.models.Category || mongoose10.model("Category", categorySchema);

// src/controllers/ai.controller.ts
var aiChatSchema = z4.object({
  message: z4.string().trim().min(1, "Please enter a question").max(1e3),
  history: z4.array(
    z4.object({
      role: z4.enum(["user", "assistant"]),
      content: z4.string().max(2e3)
    })
  ).max(12).optional()
});
async function askGroceryAssistant(req, res, next) {
  try {
    if (!env.GEMINI_API_KEY) {
      throw new AppError(
        "Gemini AI assistant is not configured on the server",
        503,
        "AI_NOT_CONFIGURED"
      );
    }
    const { message, history = [] } = req.body;
    const products = await ProductModel.find().populate("categoryId", "name").populate("storeId", "name").limit(40).lean();
    const catalogueLines = products.map((p) => {
      const effective = typeof p.discountPrice === "number" && p.discountPrice > 0 && p.discountPrice < p.price ? `\u09F3${p.discountPrice} (was \u09F3${p.price})` : `\u09F3${p.price}`;
      const status = p.isAvailable && p.stock > 0 ? `In stock (${p.stock})` : "OUT OF STOCK";
      return `- ${p.name} | Category: ${p.categoryId?.name ?? "Grocery"} | Store: ${p.storeId?.name ?? "Partner Store"} | Unit: ${p.unit} | Price: ${effective} | ${status}`;
    });
    const systemInstruction = [
      "You are GreenBasket's friendly Grocery Shopping Assistant.",
      "Help customers with grocery questions, meal-based grocery lists, weekly shopping plans, product unit/quantity explanations, and product recommendations.",
      "Always prioritize suggesting real products from the GreenBasket catalogue below (mentioning exact name, unit, store, and \u09F3 price).",
      "If a requested item is OUT OF STOCK or not in the catalogue, clearly say so and recommend available in-stock alternatives from the catalogue.",
      "Keep answers concise, helpful, and formatted with clean bullet points.",
      "",
      "CURRENT GREENBASKET CATALOGUE:",
      ...catalogueLines
    ].join("\n");
    const contents = [
      ...history.map((turn) => ({
        role: turn.role === "assistant" ? "model" : "user",
        parts: [{ text: turn.content }]
      })),
      {
        role: "user",
        parts: [{ text: message }]
      }
    ];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
      env.GEMINI_API_KEY
    )}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: {
          temperature: 0.5,
          maxOutputTokens: 700
        }
      })
    });
    if (response.status === 429) {
      throw new AppError(
        "AI assistant is temporarily busy due to rate limits. Please try again in a moment.",
        429,
        "AI_RATE_LIMITED"
      );
    }
    if (!response.ok) {
      throw new AppError("Failed to get a response from Gemini AI", 502, "AI_UPSTREAM_ERROR");
    }
    const json = await response.json();
    const reply = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "I could not generate a suggestion right now. Please try rephrasing your grocery question.";
    res.status(200).json({
      success: true,
      data: { reply }
    });
  } catch (err) {
    next(err);
  }
}

// src/middleware/rateLimit.ts
function createRateLimiter({ windowMs, maxRequests }) {
  const hits = /* @__PURE__ */ new Map();
  return (req, _res, next) => {
    if (process.env.NODE_ENV === "test") {
      next();
      return;
    }
    const key = req.ip || "unknown";
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      next(new AppError("Too many requests. Please wait a moment.", 429, "RATE_LIMITED"));
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

// src/routes/ai.routes.ts
var router2 = Router2();
var aiLimiter = createRateLimiter({ windowMs: 6e4, maxRequests: 20 });
router2.post("/assistant", aiLimiter, validateRequest({ body: aiChatSchema }), askGroceryAssistant);
var aiRoutes = router2;

// src/routes/cart.routes.ts
import { Router as Router3 } from "express";

// src/controllers/cart.controller.ts
import { Types as Types8 } from "mongoose";

// src/models/Cart.model.ts
import mongoose11, { Schema as Schema8 } from "mongoose";
var cartItemSchema = new Schema8(
  {
    productId: { type: Schema8.Types.ObjectId, ref: "Product", required: true },
    storeId: { type: Schema8.Types.ObjectId, ref: "Store", required: true },
    quantity: { type: Number, required: true, min: 1 }
  },
  { _id: false }
);
var cartSchema = new Schema8(
  {
    userId: { type: Schema8.Types.ObjectId, ref: "User", required: true, unique: true },
    items: { type: [cartItemSchema], default: [] }
  },
  { timestamps: true }
);
var CartModel = mongoose11.models.Cart || mongoose11.model("Cart", cartSchema);

// src/controllers/cart.controller.ts
async function formatUserCart(userId) {
  const cart = await CartModel.findOne({ userId: new Types8.ObjectId(userId) }).populate({
    path: "items.productId",
    select: "name slug image unit price discountPrice stock isAvailable storeId",
    populate: { path: "storeId", select: "name slug" }
  }).lean();
  if (!cart) {
    return {
      items: [],
      totalQuantity: 0,
      subtotal: 0
    };
  }
  let totalQuantity = 0;
  let subtotal = 0;
  const items = (cart.items ?? []).map((entry) => {
    const prod = entry.productId;
    if (!prod || !prod._id) return null;
    const hasDiscount = typeof prod.discountPrice === "number" && prod.discountPrice > 0 && prod.discountPrice < prod.price;
    const effectivePrice = hasDiscount ? prod.discountPrice : prod.price;
    const lineTotal = effectivePrice * entry.quantity;
    totalQuantity += entry.quantity;
    subtotal += lineTotal;
    return {
      productId: String(prod._id),
      name: prod.name,
      slug: prod.slug,
      image: prod.image,
      unit: prod.unit,
      price: prod.price,
      discountPrice: prod.discountPrice ?? null,
      effectivePrice,
      stock: prod.stock,
      isAvailable: prod.isAvailable,
      storeId: prod.storeId?._id ? String(prod.storeId._id) : String(entry.storeId),
      storeName: prod.storeId?.name ?? "GreenBasket Store",
      quantity: entry.quantity,
      lineTotal
    };
  }).filter((item) => item !== null);
  return {
    items,
    totalQuantity,
    subtotal
  };
}
async function getCart(req, res, next) {
  try {
    const data = await formatUserCart(req.user.id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
async function addCartItem(req, res, next) {
  try {
    const { productId, quantity } = req.body;
    if (!Types8.ObjectId.isValid(productId)) {
      throw new AppError("Invalid product ID", 400, "INVALID_PRODUCT_ID");
    }
    const product = await ProductModel.findById(productId);
    if (!product || !product.isAvailable || product.stock <= 0) {
      throw new AppError("This product is currently out of stock", 409, "OUT_OF_STOCK");
    }
    const userObjectId = new Types8.ObjectId(req.user.id);
    let cart = await CartModel.findOne({ userId: userObjectId });
    if (!cart) {
      if (quantity > product.stock) {
        throw new AppError(`Only ${product.stock} available in stock`, 409, "INSUFFICIENT_STOCK");
      }
      cart = await CartModel.create({
        userId: userObjectId,
        items: [{ productId: product._id, storeId: product.storeId, quantity }]
      });
    } else {
      const existing = cart.items.find(
        (item) => String(item.productId) === String(product._id)
      );
      const nextQty = (existing ? existing.quantity : 0) + quantity;
      if (nextQty > product.stock) {
        throw new AppError(`Only ${product.stock} available in stock`, 409, "INSUFFICIENT_STOCK");
      }
      if (existing) {
        existing.quantity = nextQty;
      } else {
        cart.items.push({ productId: product._id, storeId: product.storeId, quantity });
      }
      await cart.save();
    }
    const data = await formatUserCart(req.user.id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
async function updateCartItem(req, res, next) {
  try {
    const productId = String(req.params.productId ?? "");
    const { quantity } = req.body;
    if (!Types8.ObjectId.isValid(productId)) {
      throw new AppError("Invalid product ID", 400, "INVALID_PRODUCT_ID");
    }
    const product = await ProductModel.findById(productId);
    if (!product || !product.isAvailable || product.stock < quantity) {
      throw new AppError(
        `Only ${product?.stock ?? 0} available in stock`,
        409,
        "INSUFFICIENT_STOCK"
      );
    }
    const cart = await CartModel.findOne({ userId: new Types8.ObjectId(req.user.id) });
    if (!cart) {
      throw new AppError("Cart not found", 404, "CART_NOT_FOUND");
    }
    const item = cart.items.find(
      (entry) => String(entry.productId) === productId
    );
    if (!item) {
      throw new AppError("Item not found in cart", 404, "CART_ITEM_NOT_FOUND");
    }
    item.quantity = quantity;
    await cart.save();
    const data = await formatUserCart(req.user.id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
async function removeCartItem(req, res, next) {
  try {
    const productId = String(req.params.productId ?? "");
    if (!Types8.ObjectId.isValid(productId)) {
      throw new AppError("Invalid product ID", 400, "INVALID_PRODUCT_ID");
    }
    await CartModel.updateOne(
      { userId: new Types8.ObjectId(req.user.id) },
      { $pull: { items: { productId: new Types8.ObjectId(productId) } } }
    );
    const data = await formatUserCart(req.user.id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
async function clearCart(req, res, next) {
  try {
    await CartModel.updateOne(
      { userId: new Types8.ObjectId(req.user.id) },
      { $set: { items: [] } }
    );
    res.status(200).json({
      success: true,
      data: { items: [], totalQuantity: 0, subtotal: 0 }
    });
  } catch (err) {
    next(err);
  }
}

// src/validators/cart.validator.ts
import { z as z5 } from "zod";
var addCartItemSchema = z5.object({
  productId: z5.string().min(1, "Product ID is required"),
  quantity: z5.coerce.number().int().min(1, "Quantity must be at least 1").max(99).default(1)
});
var updateCartItemSchema = z5.object({
  quantity: z5.coerce.number().int().min(1, "Quantity must be at least 1").max(99)
});

// src/routes/cart.routes.ts
var router3 = Router3();
router3.use(requireAuth);
router3.get("/", getCart);
router3.post("/items", validateRequest({ body: addCartItemSchema }), addCartItem);
router3.patch("/items/:productId", validateRequest({ body: updateCartItemSchema }), updateCartItem);
router3.delete("/items/:productId", removeCartItem);
router3.delete("/", clearCart);
var cartRoutes = router3;

// src/routes/category.routes.ts
import { Router as Router4 } from "express";

// src/controllers/category.controller.ts
async function listCategories(req, res, next) {
  try {
    const includeInactive = req.query.includeInactive === "true";
    const filter = includeInactive ? {} : { isActive: true };
    const categories = await CategoryModel.find(filter).sort({ name: 1 }).lean();
    res.status(200).json({
      success: true,
      data: categories
    });
  } catch (err) {
    next(err);
  }
}
async function createCategory(req, res, next) {
  try {
    const { name, image, description, isActive } = req.body;
    const slug = toSlug(name);
    const existing = await CategoryModel.findOne({ $or: [{ name }, { slug }] });
    if (existing) {
      throw new AppError("Category with this name already exists", 409, "DUPLICATE_CATEGORY");
    }
    const category = await CategoryModel.create({
      name,
      slug,
      image: image || void 0,
      description,
      isActive: isActive ?? true
    });
    res.status(201).json({
      success: true,
      data: category
    });
  } catch (err) {
    next(err);
  }
}
async function updateCategory(req, res, next) {
  try {
    const { id } = req.params;
    const body = req.body;
    const updateData = { ...body };
    if (body.name) {
      updateData.slug = toSlug(body.name);
    }
    const updated = await CategoryModel.findByIdAndUpdate(
      id,
      { $set: updateData },
      { returnDocument: "after", runValidators: true }
    );
    if (!updated) {
      throw new AppError("Category not found", 404, "CATEGORY_NOT_FOUND");
    }
    res.status(200).json({
      success: true,
      data: updated
    });
  } catch (err) {
    next(err);
  }
}
async function deleteCategory(req, res, next) {
  try {
    const { id } = req.params;
    const deleted = await CategoryModel.findByIdAndDelete(id);
    if (!deleted) {
      throw new AppError("Category not found", 404, "CATEGORY_NOT_FOUND");
    }
    res.status(200).json({
      success: true,
      message: "Category deleted"
    });
  } catch (err) {
    next(err);
  }
}

// src/validators/category.validator.ts
import { z as z6 } from "zod";
var createCategorySchema = z6.object({
  name: z6.string().trim().min(2, "Category name must be at least 2 characters").max(80),
  image: z6.string().url("Image must be a valid URL").optional().or(z6.literal("")),
  description: z6.string().trim().max(300).optional(),
  isActive: z6.boolean().optional()
});
var updateCategorySchema = createCategorySchema.partial();

// src/routes/category.routes.ts
var router4 = Router4();
router4.get("/", listCategories);
router4.post(
  "/",
  requireAuth,
  requireRole("admin", "store_manager"),
  validateRequest({ body: createCategorySchema }),
  createCategory
);
router4.patch(
  "/:id",
  requireAuth,
  requireRole("admin"),
  validateRequest({ body: updateCategorySchema }),
  updateCategory
);
router4.delete("/:id", requireAuth, requireRole("admin"), deleteCategory);
var categoryRoutes = router4;

// src/routes/manager.routes.ts
import { Router as Router5 } from "express";
import multer from "multer";

// src/controllers/manager.controller.ts
import { Types as Types9 } from "mongoose";
import { z as z7 } from "zod";

// src/services/cloudinary.service.ts
import { v2 as cloudinary } from "cloudinary";
var configured = false;
function ensureCloudinaryConfigured() {
  if (configured) return;
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new AppError(
      "Cloudinary credentials are not configured on the server",
      503,
      "CLOUDINARY_NOT_CONFIGURED"
    );
  }
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET
  });
  configured = true;
}
async function uploadImageBuffer(buffer, folder = "greenbasket") {
  ensureCloudinaryConfigured();
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: "image" },
      (error, result) => {
        if (error || !result?.secure_url) {
          reject(new AppError("Failed to upload image to Cloudinary", 502, "UPLOAD_FAILED"));
          return;
        }
        resolve(result.secure_url);
      }
    );
    stream.end(buffer);
  });
}

// src/services/inventory.service.ts
async function reserveInventory(items) {
  const reserved = [];
  try {
    for (const item of items) {
      const updated = await ProductModel.findOneAndUpdate(
        {
          _id: item.productId,
          stock: { $gte: item.quantity },
          isAvailable: true
        },
        { $inc: { stock: -item.quantity } },
        { new: true }
      );
      if (!updated) {
        throw new AppError(
          `Insufficient stock or unavailable product: ${String(item.productId)}`,
          409,
          "INSUFFICIENT_STOCK"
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
async function restoreInventory(items) {
  for (const item of items) {
    await ProductModel.updateOne(
      { _id: item.productId },
      {
        $inc: { stock: item.quantity },
        $set: { isAvailable: true }
      }
    );
  }
}

// src/controllers/manager.controller.ts
var updateOrderStatusSchema = z7.object({
  orderStatus: z7.enum(ORDER_STATUSES)
});
async function resolveManagerStore(userId, assignedStoreId) {
  if (assignedStoreId && Types9.ObjectId.isValid(assignedStoreId)) {
    const store = await StoreModel.findById(assignedStoreId).lean();
    if (store) return store;
  }
  const byManager = await StoreModel.findOne({ managerId: new Types9.ObjectId(userId) }).lean();
  if (!byManager) {
    throw new AppError(
      "No store is assigned to your manager account. Contact Admin.",
      403,
      "STORE_NOT_ASSIGNED"
    );
  }
  return byManager;
}
async function getManagerOverview(req, res, next) {
  try {
    const store = await resolveManagerStore(req.user.id, req.user.assignedStoreId);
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
                $cond: [{ $and: [{ $gt: ["$stock", 0] }, { $eq: ["$isAvailable", true] }] }, 1, 0]
              }
            },
            lowStockProducts: {
              $sum: {
                $cond: [
                  { $and: [{ $gt: ["$stock", 0] }, { $lte: ["$stock", lowStockThreshold] }] },
                  1,
                  0
                ]
              }
            },
            outOfStockProducts: {
              $sum: { $cond: [{ $eq: ["$stock", 0] }, 1, 0] }
            }
          }
        }
      ]),
      OrderModel.aggregate([
        { $match: { storeId: store._id } },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            pendingOrders: {
              $sum: { $cond: [{ $eq: ["$orderStatus", "pending"] }, 1, 0] }
            },
            completedOrders: {
              $sum: { $cond: [{ $eq: ["$orderStatus", "delivered"] }, 1, 0] }
            },
            totalSales: {
              $sum: {
                $cond: [{ $ne: ["$orderStatus", "cancelled"] }, "$totalAmount", 0]
              }
            }
          }
        }
      ]),
      OrderModel.aggregate([
        { $match: { storeId: store._id } },
        { $group: { _id: "$orderStatus", count: { $sum: 1 } } }
      ])
    ]);
    const pStats = productAgg[0] ?? {};
    const oStats = orderAgg[0] ?? {};
    res.status(200).json({
      success: true,
      data: {
        store: {
          _id: store._id,
          name: store.name,
          address: store.address
        },
        totalProducts: pStats.totalProducts ?? 0,
        availableProducts: pStats.availableProducts ?? 0,
        lowStockProducts: pStats.lowStockProducts ?? 0,
        outOfStockProducts: pStats.outOfStockProducts ?? 0,
        totalOrders: oStats.totalOrders ?? 0,
        pendingOrders: oStats.pendingOrders ?? 0,
        completedOrders: oStats.completedOrders ?? 0,
        totalSales: oStats.totalSales ?? 0,
        ordersByStatus: ordersByStatus.map((row) => ({
          status: row._id,
          count: row.count
        }))
      }
    });
  } catch (err) {
    next(err);
  }
}
async function listManagerProducts(req, res, next) {
  try {
    const store = await resolveManagerStore(req.user.id, req.user.assignedStoreId);
    const products = await ProductModel.find({ storeId: store._id }).populate("categoryId", "name slug").sort({ createdAt: -1 }).lean();
    res.status(200).json({ success: true, data: products });
  } catch (err) {
    next(err);
  }
}
async function createManagerProduct(req, res, next) {
  try {
    const store = await resolveManagerStore(req.user.id, req.user.assignedStoreId);
    const body = req.body;
    const name = String(body.name ?? "").trim();
    const description = String(body.description ?? "").trim();
    const categoryId = String(body.categoryId ?? "").trim();
    const unit = String(body.unit ?? "").trim();
    const price = Number(body.price);
    const discountPrice = body.discountPrice !== void 0 && body.discountPrice !== "" && body.discountPrice !== null ? Number(body.discountPrice) : null;
    const stock = Number(body.stock ?? 0);
    const isFeatured = body.isFeatured === true || body.isFeatured === "true";
    if (!name || !description || !unit || !Types9.ObjectId.isValid(categoryId) || Number.isNaN(price)) {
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
      categoryId: new Types9.ObjectId(categoryId),
      storeId: store._id,
      unit,
      price,
      discountPrice,
      stock: Math.max(0, stock),
      isFeatured,
      isAvailable: stock > 0
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}
async function updateManagerProduct(req, res, next) {
  try {
    const store = await resolveManagerStore(req.user.id, req.user.assignedStoreId);
    const productId = String(req.params.id ?? "");
    if (!Types9.ObjectId.isValid(productId)) {
      throw new AppError("Invalid product ID", 400, "INVALID_PRODUCT_ID");
    }
    const existing = await ProductModel.findOne({
      _id: new Types9.ObjectId(productId),
      storeId: store._id
    });
    if (!existing) {
      throw new AppError("Product not found in your store", 404, "PRODUCT_NOT_FOUND");
    }
    const body = req.body;
    if (typeof body.name === "string" && body.name.trim()) existing.name = body.name.trim();
    if (typeof body.description === "string" && body.description.trim()) {
      existing.description = body.description.trim();
    }
    if (typeof body.unit === "string" && body.unit.trim()) existing.unit = body.unit.trim();
    if (typeof body.categoryId === "string" && Types9.ObjectId.isValid(body.categoryId)) {
      existing.categoryId = new Types9.ObjectId(body.categoryId);
    }
    if (body.price !== void 0) existing.price = Number(body.price);
    if (body.discountPrice !== void 0) {
      existing.discountPrice = body.discountPrice === "" || body.discountPrice === null ? null : Number(body.discountPrice);
    }
    if (body.stock !== void 0) {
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
async function deleteManagerProduct(req, res, next) {
  try {
    const store = await resolveManagerStore(req.user.id, req.user.assignedStoreId);
    const productId = String(req.params.id ?? "");
    if (!Types9.ObjectId.isValid(productId)) {
      throw new AppError("Invalid product ID", 400, "INVALID_PRODUCT_ID");
    }
    const deleted = await ProductModel.findOneAndDelete({
      _id: new Types9.ObjectId(productId),
      storeId: store._id
    });
    if (!deleted) {
      throw new AppError("Product not found in your store", 404, "PRODUCT_NOT_FOUND");
    }
    res.status(200).json({ success: true, message: "Product deleted" });
  } catch (err) {
    next(err);
  }
}
async function listManagerOrders(req, res, next) {
  try {
    const store = await resolveManagerStore(req.user.id, req.user.assignedStoreId);
    const orders = await OrderModel.find({ storeId: store._id }).populate("userId", "name email").sort({ createdAt: -1 }).lean();
    res.status(200).json({ success: true, data: orders });
  } catch (err) {
    next(err);
  }
}
async function updateManagerOrderStatus(req, res, next) {
  try {
    const store = await resolveManagerStore(req.user.id, req.user.assignedStoreId);
    const orderId = String(req.params.id ?? "");
    const { orderStatus } = req.body;
    if (!Types9.ObjectId.isValid(orderId)) {
      throw new AppError("Invalid order ID", 400, "INVALID_ORDER_ID");
    }
    const order = await OrderModel.findOne({
      _id: new Types9.ObjectId(orderId),
      storeId: store._id
    });
    if (!order) {
      throw new AppError("Order not found in your store", 404, "ORDER_NOT_FOUND");
    }
    if (!canTransitionOrderStatus(order.orderStatus, orderStatus)) {
      throw new AppError(
        `Cannot transition order from ${order.orderStatus} to ${orderStatus}`,
        409,
        "INVALID_STATUS_TRANSITION"
      );
    }
    order.orderStatus = orderStatus;
    order.statusHistory = [
      ...order.statusHistory ?? [],
      { status: orderStatus, changedAt: /* @__PURE__ */ new Date() }
    ];
    if (orderStatus === "delivered" && order.paymentMethod === "COD") {
      order.paymentStatus = "Paid";
    }
    if (orderStatus === "cancelled" && !order.stockRestored) {
      await restoreInventory(
        order.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity
        }))
      );
      order.stockRestored = true;
    }
    await order.save();
    if (orderStatus === "cancelled" && order.paymentMethod === "STRIPE" && order.paymentStatus === "Paid") {
      await executeStripeRefund(order);
    }
    res.status(200).json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
}

// src/routes/manager.routes.ts
var upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (!file.mimetype.startsWith("image/")) {
      cb(new AppError("Only image files are allowed", 400, "INVALID_FILE_TYPE"));
      return;
    }
    cb(null, true);
  }
});
var router5 = Router5();
router5.use(requireAuth, requireRole("store_manager"));
router5.get("/overview", getManagerOverview);
router5.get("/products", listManagerProducts);
router5.post("/products", upload.single("imageFile"), createManagerProduct);
router5.patch("/products/:id", upload.single("imageFile"), updateManagerProduct);
router5.delete("/products/:id", deleteManagerProduct);
router5.get("/orders", listManagerOrders);
router5.patch(
  "/orders/:id/status",
  validateRequest({ body: updateOrderStatusSchema }),
  updateManagerOrderStatus
);
var managerRoutes = router5;

// src/routes/message.routes.ts
import { Router as Router6 } from "express";

// src/controllers/message.controller.ts
import { Types as Types11 } from "mongoose";
import { z as z8 } from "zod";

// src/models/Message.model.ts
import mongoose12, { Schema as Schema9 } from "mongoose";
var messageSchema = new Schema9(
  {
    storeId: {
      type: Schema9.Types.ObjectId,
      ref: "Store",
      required: true,
      index: true
    },
    senderId: {
      type: Schema9.Types.ObjectId,
      ref: "User",
      required: true
    },
    senderRole: {
      type: String,
      enum: ["admin", "store_manager"],
      required: true
    },
    orderNumber: {
      type: String,
      trim: true,
      maxlength: 60
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1e3
    },
    readByAdmin: {
      type: Boolean,
      default: false
    },
    readByManager: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);
messageSchema.index({ storeId: 1, createdAt: 1 });
var MessageModel = mongoose12.models.Message || mongoose12.model("Message", messageSchema);

// src/controllers/message.controller.ts
var createMessageSchema = z8.object({
  storeId: z8.string().optional(),
  orderNumber: z8.string().trim().max(60).optional(),
  message: z8.string().trim().min(1, "Message cannot be empty").max(1e3)
});
async function listMessages(req, res, next) {
  try {
    const userId = req.user.id;
    const role = req.user.role;
    const filter = {};
    if (role === "store_manager") {
      const manager = await UserModel.findById(userId).select("assignedStoreId").lean();
      if (!manager?.assignedStoreId) {
        res.status(200).json({ success: true, data: [] });
        return;
      }
      filter.storeId = manager.assignedStoreId;
    } else if (role === "admin") {
      const storeId = typeof req.query.storeId === "string" ? req.query.storeId.trim() : "";
      if (storeId && Types11.ObjectId.isValid(storeId)) {
        filter.storeId = new Types11.ObjectId(storeId);
      }
    }
    const messages = await MessageModel.find(filter).populate("senderId", "name role").populate("storeId", "name").sort({ createdAt: 1 }).limit(200).lean();
    res.status(200).json({ success: true, data: messages });
  } catch (err) {
    next(err);
  }
}
async function sendMessage(req, res, next) {
  try {
    const userId = req.user.id;
    const role = req.user.role;
    const { storeId: requestedStoreId, orderNumber, message } = req.body;
    let targetStoreId;
    if (role === "store_manager") {
      const manager = await UserModel.findById(userId).select("assignedStoreId").lean();
      if (!manager?.assignedStoreId) {
        throw new AppError(
          "No store is assigned to your manager account yet",
          400,
          "NO_ASSIGNED_STORE"
        );
      }
      targetStoreId = manager.assignedStoreId;
    } else {
      if (!requestedStoreId || !Types11.ObjectId.isValid(requestedStoreId)) {
        throw new AppError("Please select a valid store to message", 400, "INVALID_STORE_ID");
      }
      const storeExists = await StoreModel.exists({ _id: new Types11.ObjectId(requestedStoreId) });
      if (!storeExists) {
        throw new AppError("Store not found", 404, "STORE_NOT_FOUND");
      }
      targetStoreId = new Types11.ObjectId(requestedStoreId);
    }
    const created = await MessageModel.create({
      storeId: targetStoreId,
      senderId: new Types11.ObjectId(userId),
      senderRole: role === "admin" ? "admin" : "store_manager",
      orderNumber: orderNumber?.trim() || void 0,
      message: message.trim(),
      readByAdmin: role === "admin",
      readByManager: role === "store_manager"
    });
    const populated = await MessageModel.findById(created._id).populate("senderId", "name role").populate("storeId", "name").lean();
    res.status(201).json({ success: true, data: populated });
  } catch (err) {
    next(err);
  }
}
async function getUnreadMessageCount(req, res, next) {
  try {
    const userId = req.user.id;
    const role = req.user.role;
    if (role === "admin") {
      const count2 = await MessageModel.countDocuments({
        senderRole: "store_manager",
        readByAdmin: false
      });
      res.status(200).json({ success: true, data: { count: count2 } });
      return;
    }
    const manager = await UserModel.findById(userId).select("assignedStoreId").lean();
    if (!manager?.assignedStoreId) {
      res.status(200).json({ success: true, data: { count: 0 } });
      return;
    }
    const count = await MessageModel.countDocuments({
      storeId: manager.assignedStoreId,
      senderRole: "admin",
      readByManager: false
    });
    res.status(200).json({ success: true, data: { count } });
  } catch (err) {
    next(err);
  }
}
async function markMessagesRead(req, res, next) {
  try {
    const userId = req.user.id;
    const role = req.user.role;
    if (role === "admin") {
      const storeId = typeof req.body?.storeId === "string" ? req.body.storeId.trim() : "";
      const filter = {
        senderRole: "store_manager",
        readByAdmin: false
      };
      if (storeId && Types11.ObjectId.isValid(storeId)) {
        filter.storeId = new Types11.ObjectId(storeId);
      }
      await MessageModel.updateMany(filter, { $set: { readByAdmin: true } });
      res.status(200).json({ success: true });
      return;
    }
    const manager = await UserModel.findById(userId).select("assignedStoreId").lean();
    if (manager?.assignedStoreId) {
      await MessageModel.updateMany(
        {
          storeId: manager.assignedStoreId,
          senderRole: "admin",
          readByManager: false
        },
        { $set: { readByManager: true } }
      );
    }
    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
}

// src/routes/message.routes.ts
var router6 = Router6();
router6.use(requireAuth, requireRole("admin", "store_manager"));
router6.get("/", listMessages);
router6.get("/unread-count", getUnreadMessageCount);
router6.patch("/read", markMessagesRead);
router6.post("/", validateRequest({ body: createMessageSchema }), sendMessage);
var messageRoutes = router6;

// src/routes/order.routes.ts
import { Router as Router7 } from "express";

// src/controllers/order.controller.ts
import { Types as Types13 } from "mongoose";

// src/services/checkout.service.ts
import crypto2 from "node:crypto";
import { Types as Types12 } from "mongoose";
import Stripe2 from "stripe";
async function getSettings() {
  const settings = await PlatformSettingsModel.findOne({ key: "default" }).lean();
  return {
    currency: settings?.currency ?? "BDT",
    currencySymbol: settings?.currencySymbol ?? "\u09F3",
    deliveryFee: settings?.deliveryFee ?? 60,
    freeDeliveryThreshold: settings?.freeDeliveryThreshold ?? 1e3
  };
}
async function previewCheckout(userId) {
  const cart = await CartModel.findOne({ userId: new Types12.ObjectId(userId) }).populate({
    path: "items.productId",
    select: "name image unit price discountPrice stock isAvailable storeId",
    populate: { path: "storeId", select: "name" }
  }).lean();
  if (!cart || !cart.items || cart.items.length === 0) {
    throw new AppError("Your shopping cart is empty", 400, "EMPTY_CART");
  }
  const settings = await getSettings();
  const byStore = /* @__PURE__ */ new Map();
  const typedItems = cart.items;
  for (const entry of typedItems) {
    const prod = entry.productId;
    if (!prod || !prod._id) continue;
    if (!prod.isAvailable || prod.stock < entry.quantity) {
      throw new AppError(
        `Insufficient stock for ${prod.name}. Available: ${prod.stock}`,
        409,
        "INSUFFICIENT_STOCK"
      );
    }
    const hasDiscount = typeof prod.discountPrice === "number" && prod.discountPrice > 0 && prod.discountPrice < prod.price;
    const effectivePrice = hasDiscount ? prod.discountPrice : prod.price;
    const lineTotal = effectivePrice * entry.quantity;
    const lineDiscount = (prod.price - effectivePrice) * entry.quantity;
    const storeId = prod.storeId?._id ? String(prod.storeId._id) : String(entry.storeId);
    const storeName = prod.storeId?.name ?? "GreenBasket Store";
    const group = byStore.get(storeId) ?? {
      storeName,
      items: [],
      subtotal: 0,
      discountTotal: 0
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
      lineTotal
    });
    group.subtotal += lineTotal;
    group.discountTotal += lineDiscount;
    byStore.set(storeId, group);
  }
  const storeOrders = [];
  let grandSubtotal = 0;
  let grandDiscount = 0;
  let grandDeliveryFee = 0;
  for (const [storeId, group] of byStore.entries()) {
    const storeDeliveryFee = group.subtotal >= settings.freeDeliveryThreshold ? 0 : settings.deliveryFee;
    const totalAmount = group.subtotal + storeDeliveryFee;
    storeOrders.push({
      storeId,
      storeName: group.storeName,
      items: group.items,
      subtotal: group.subtotal,
      discountTotal: group.discountTotal,
      deliveryFee: storeDeliveryFee,
      totalAmount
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
    totalAmount: grandSubtotal + grandDeliveryFee
  };
}
function generateOrderNumber() {
  const random = crypto2.randomBytes(3).toString("hex").toUpperCase();
  return `GB-${Date.now().toString().slice(-6)}-${random}`;
}
async function placeOrder(userId, deliveryAddress, paymentMethod) {
  const preview = await previewCheckout(userId);
  const stockItems = preview.storeOrders.flatMap(
    (storeOrder) => storeOrder.items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity
    }))
  );
  await reserveInventory(stockItems);
  const createdOrders = await OrderModel.insertMany(
    preview.storeOrders.map((storeOrder) => ({
      orderNumber: generateOrderNumber(),
      userId: new Types12.ObjectId(userId),
      storeId: new Types12.ObjectId(storeOrder.storeId),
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
      statusHistory: [{ status: "pending", changedAt: /* @__PURE__ */ new Date() }],
      stockRestored: false
    }))
  );
  const transactionId = `TXN-${Date.now()}-${crypto2.randomBytes(3).toString("hex").toUpperCase()}`;
  const payment = await PaymentModel.create({
    orderIds: createdOrders.map((order) => order._id),
    userId: new Types12.ObjectId(userId),
    transactionId,
    gateway: paymentMethod,
    amount: preview.totalAmount,
    currency: preview.currency,
    status: "Unpaid",
    paidAt: null
  });
  if (paymentMethod === "COD") {
    await CartModel.updateOne({ userId: new Types12.ObjectId(userId) }, { $set: { items: [] } });
    return {
      orders: createdOrders,
      payment,
      checkoutUrl: null
    };
  }
  if (!env.STRIPE_SECRET_KEY) {
    throw new AppError(
      "Stripe payment is not configured on the server",
      503,
      "PAYMENT_NOT_CONFIGURED"
    );
  }
  const stripe = new Stripe2(env.STRIPE_SECRET_KEY);
  const clientBase = env.CLIENT_URL.split(",")[0].trim();
  const lineItems = preview.storeOrders.flatMap(
    (storeOrder) => [
      ...storeOrder.items.map((item) => ({
        price_data: {
          currency: preview.currency.toLowerCase(),
          product_data: {
            name: `${item.name} (${item.unit}) \u2014 ${storeOrder.storeName}`
          },
          unit_amount: Math.round(item.effectivePrice * 100)
        },
        quantity: item.quantity
      })),
      ...storeOrder.deliveryFee > 0 ? [
        {
          price_data: {
            currency: preview.currency.toLowerCase(),
            product_data: {
              name: `Delivery Charge \u2014 ${storeOrder.storeName}`
            },
            unit_amount: Math.round(storeOrder.deliveryFee * 100)
          },
          quantity: 1
        }
      ] : []
    ]
  );
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: lineItems,
    success_url: `${clientBase}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${clientBase}/payment/cancel?session_id={CHECKOUT_SESSION_ID}`,
    metadata: {
      paymentId: String(payment._id),
      userId
    }
  });
  payment.stripeSessionId = session.id;
  await payment.save();
  return {
    orders: createdOrders,
    payment,
    checkoutUrl: session.url
  };
}

// src/controllers/order.controller.ts
async function getCheckoutPreview(req, res, next) {
  try {
    const preview = await previewCheckout(req.user.id);
    res.status(200).json({ success: true, data: preview });
  } catch (err) {
    next(err);
  }
}
async function submitCheckout(req, res, next) {
  try {
    const { deliveryAddress, paymentMethod } = req.body;
    const result = await placeOrder(req.user.id, deliveryAddress, paymentMethod);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
async function getCustomerOverview(req, res, next) {
  try {
    const userId = new Types13.ObjectId(req.user.id);
    const [statsAgg, recentOrders] = await Promise.all([
      OrderModel.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            pendingOrders: {
              $sum: { $cond: [{ $eq: ["$orderStatus", "pending"] }, 1, 0] }
            },
            completedOrders: {
              $sum: { $cond: [{ $eq: ["$orderStatus", "delivered"] }, 1, 0] }
            },
            cancelledOrders: {
              $sum: { $cond: [{ $eq: ["$orderStatus", "cancelled"] }, 1, 0] }
            }
          }
        }
      ]),
      OrderModel.find({ userId }).populate("storeId", "name slug").sort({ createdAt: -1 }).limit(5).lean()
    ]);
    const stats = statsAgg[0] ?? {};
    res.status(200).json({
      success: true,
      data: {
        totalOrders: stats.totalOrders ?? 0,
        pendingOrders: stats.pendingOrders ?? 0,
        completedOrders: stats.completedOrders ?? 0,
        cancelledOrders: stats.cancelledOrders ?? 0,
        recentOrders
      }
    });
  } catch (err) {
    next(err);
  }
}
async function getMyOrders(req, res, next) {
  try {
    const orders = await OrderModel.find({ userId: new Types13.ObjectId(req.user.id) }).populate("storeId", "name slug").sort({ createdAt: -1 }).lean();
    res.status(200).json({ success: true, data: orders });
  } catch (err) {
    next(err);
  }
}
async function cancelMyOrder(req, res, next) {
  try {
    const orderId = String(req.params.id ?? "");
    if (!Types13.ObjectId.isValid(orderId)) {
      throw new AppError("Invalid order ID", 400, "INVALID_ORDER_ID");
    }
    const order = await OrderModel.findOne({
      _id: new Types13.ObjectId(orderId),
      userId: new Types13.ObjectId(req.user.id)
    });
    if (!order) {
      throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
    }
    if (!canCustomerCancelOrder(order.orderStatus)) {
      throw new AppError(
        `Order cannot be cancelled when status is ${order.orderStatus}`,
        409,
        "CANNOT_CANCEL_ORDER"
      );
    }
    order.orderStatus = "cancelled";
    order.statusHistory = [
      ...order.statusHistory ?? [],
      { status: "cancelled", changedAt: /* @__PURE__ */ new Date() }
    ];
    if (order.paymentMethod === "STRIPE" && order.paymentStatus === "Paid") {
      order.refundStatus = "requested";
    }
    if (!order.stockRestored) {
      await restoreInventory(
        order.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity
        }))
      );
      order.stockRestored = true;
    }
    await order.save();
    res.status(200).json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
}

// src/validators/order.validator.ts
import { z as z9 } from "zod";
var checkoutSchema = z9.object({
  deliveryAddress: z9.object({
    name: z9.string().trim().min(2, "Customer name is required").max(120),
    phone: z9.string().trim().min(6, "Valid contact number is required").max(30),
    address: z9.string().trim().min(5, "Delivery address is required").max(300)
  }),
  paymentMethod: z9.enum(PAYMENT_METHODS)
});

// src/routes/order.routes.ts
var router7 = Router7();
router7.use(requireAuth);
router7.get("/customer-overview", getCustomerOverview);
router7.get("/checkout-preview", getCheckoutPreview);
router7.post("/checkout", validateRequest({ body: checkoutSchema }), submitCheckout);
router7.get("/my", getMyOrders);
router7.patch("/:id/cancel", cancelMyOrder);
var orderRoutes = router7;

// src/routes/payment.routes.ts
import { Router as Router8 } from "express";

// src/controllers/payment.controller.ts
import { Types as Types14 } from "mongoose";
import Stripe3 from "stripe";
async function confirmStripeSession(req, res, next) {
  try {
    const { sessionId } = req.body;
    if (!sessionId) {
      throw new AppError("Stripe sessionId is required", 400, "MISSING_SESSION_ID");
    }
    if (!env.STRIPE_SECRET_KEY) {
      throw new AppError("Stripe is not configured", 503, "PAYMENT_NOT_CONFIGURED");
    }
    const stripe = new Stripe3(env.STRIPE_SECRET_KEY);
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== "paid") {
      throw new AppError("Payment has not been completed", 409, "PAYMENT_NOT_PAID");
    }
    const payment = await PaymentModel.findOne({
      stripeSessionId: sessionId,
      userId: new Types14.ObjectId(req.user.id)
    });
    if (!payment) {
      throw new AppError("Payment record not found", 404, "PAYMENT_NOT_FOUND");
    }
    if (payment.status !== "Paid") {
      payment.status = "Paid";
      payment.paidAt = /* @__PURE__ */ new Date();
      await payment.save();
      await OrderModel.updateMany(
        { _id: { $in: payment.orderIds } },
        { $set: { paymentStatus: "Paid", orderStatus: "confirmed" } }
      );
      await CartModel.updateOne(
        { userId: new Types14.ObjectId(req.user.id) },
        { $set: { items: [] } }
      );
    }
    res.status(200).json({ success: true, data: payment });
  } catch (err) {
    next(err);
  }
}
async function handleUnpaidSessionTermination(userId, sessionId, targetStatus) {
  const payment = await PaymentModel.findOne({
    stripeSessionId: sessionId,
    userId: new Types14.ObjectId(userId)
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
        ...order.statusHistory ?? [],
        { status: "cancelled", changedAt: /* @__PURE__ */ new Date() }
      ];
      if (!order.stockRestored) {
        await restoreInventory(
          order.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity
          }))
        );
        order.stockRestored = true;
      }
      await order.save();
    }
  }
  return payment;
}
async function cancelStripeSession(req, res, next) {
  try {
    const { sessionId } = req.body;
    if (!sessionId) {
      throw new AppError("Stripe sessionId is required", 400, "MISSING_SESSION_ID");
    }
    const payment = await handleUnpaidSessionTermination(req.user.id, sessionId, "Cancelled");
    res.status(200).json({ success: true, data: payment });
  } catch (err) {
    next(err);
  }
}
async function failStripeSession(req, res, next) {
  try {
    const { sessionId } = req.body;
    if (!sessionId) {
      throw new AppError("Stripe sessionId is required", 400, "MISSING_SESSION_ID");
    }
    const payment = await handleUnpaidSessionTermination(req.user.id, sessionId, "Failed");
    res.status(200).json({ success: true, data: payment });
  } catch (err) {
    next(err);
  }
}

// src/routes/payment.routes.ts
var router8 = Router8();
router8.use(requireAuth);
router8.post("/confirm-session", confirmStripeSession);
router8.post("/cancel-session", cancelStripeSession);
router8.post("/fail-session", failStripeSession);
var paymentRoutes = router8;

// src/routes/product.routes.ts
import { Router as Router9 } from "express";

// src/controllers/product.controller.ts
import { Types as Types16 } from "mongoose";

// src/services/productQuery.service.ts
import { Types as Types15 } from "mongoose";
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
async function buildProductFilter(query) {
  const filter = {};
  if (query.search?.trim()) {
    const pattern = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$or = [{ name: pattern }, { description: pattern }, { unit: pattern }];
  }
  if (query.category?.trim()) {
    const cat = query.category.trim();
    if (Types15.ObjectId.isValid(cat)) {
      filter.categoryId = new Types15.ObjectId(cat);
    } else {
      const matched = await CategoryModel.findOne({ slug: cat.toLowerCase() }).select("_id").lean();
      filter.categoryId = matched?._id ?? new Types15.ObjectId("000000000000000000000000");
    }
  }
  if (query.storeId?.trim() && Types15.ObjectId.isValid(query.storeId.trim())) {
    filter.storeId = new Types15.ObjectId(query.storeId.trim());
  }
  const min = query.minPrice !== void 0 ? Number(query.minPrice) : NaN;
  const max = query.maxPrice !== void 0 ? Number(query.maxPrice) : NaN;
  if (!Number.isNaN(min) || !Number.isNaN(max)) {
    const priceRange = {};
    if (!Number.isNaN(min) && min >= 0) priceRange.$gte = min;
    if (!Number.isNaN(max) && max >= 0) priceRange.$lte = max;
    if (Object.keys(priceRange).length > 0) {
      filter.price = priceRange;
    }
  }
  if (query.inStock === "true") {
    filter.stock = { $gt: 0 };
    filter.isAvailable = true;
  }
  if (query.discounted === "true") {
    filter.discountPrice = { $ne: null, $gt: 0 };
  }
  if (query.featured === "true") {
    filter.isFeatured = true;
  }
  return filter;
}
function buildProductSort(sort) {
  switch (sort) {
    case "price_asc":
      return { price: 1, createdAt: -1 };
    case "price_desc":
      return { price: -1, createdAt: -1 };
    case "name_asc":
      return { name: 1 };
    default:
      return { createdAt: -1 };
  }
}

// src/utils/pagination.ts
function parsePagination(input, defaults = {}) {
  const defaultPage = defaults.page ?? 1;
  const defaultLimit = defaults.limit ?? 12;
  const maxLimit = defaults.maxLimit ?? 50;
  const parsedPage = Number(input.page);
  const parsedLimit = Number(input.limit);
  const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : defaultPage;
  const rawLimit = Number.isInteger(parsedLimit) && parsedLimit > 0 ? parsedLimit : defaultLimit;
  const limit = Math.min(rawLimit, maxLimit);
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}
function buildPaginationMeta(totalItems, page, limit) {
  const safeTotal = Math.max(0, totalItems);
  const totalPages = Math.max(1, Math.ceil(safeTotal / limit));
  return {
    page,
    limit,
    totalItems: safeTotal,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1
  };
}

// src/controllers/product.controller.ts
async function listProducts(req, res, next) {
  try {
    const query = req.query;
    const { page, limit, skip } = parsePagination(query, { limit: 12, maxLimit: 48 });
    const filter = await buildProductFilter(query);
    const sort = buildProductSort(query.sort);
    const [products, totalItems] = await Promise.all([
      ProductModel.find(filter).populate("categoryId", "name slug").populate("storeId", "name slug address").sort(sort).skip(skip).limit(limit).lean(),
      ProductModel.countDocuments(filter)
    ]);
    res.status(200).json({
      success: true,
      data: products,
      pagination: buildPaginationMeta(totalItems, page, limit)
    });
  } catch (err) {
    next(err);
  }
}
async function getProductDetails(req, res, next) {
  try {
    const idOrSlug = String(req.params.idOrSlug ?? "").trim();
    const filter = Types16.ObjectId.isValid(idOrSlug) ? { _id: new Types16.ObjectId(idOrSlug) } : { slug: idOrSlug.toLowerCase() };
    const product = await ProductModel.findOne(filter).populate("categoryId", "name slug").populate("storeId", "name slug address phone").lean();
    if (!product) {
      throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
    }
    res.status(200).json({
      success: true,
      data: product
    });
  } catch (err) {
    next(err);
  }
}

// src/routes/product.routes.ts
var router9 = Router9();
router9.get("/", listProducts);
router9.get("/:idOrSlug", getProductDetails);
var productRoutes = router9;

// src/routes/profile.routes.ts
import { Router as Router10 } from "express";

// src/controllers/profile.controller.ts
import mongoose13 from "mongoose";
import { z as z10 } from "zod";
var updateProfileSchema = z10.object({
  name: z10.string().trim().min(2, "Name must be at least 2 characters").max(120),
  image: z10.string().url("Image must be a valid URL").optional().or(z10.literal(""))
});
async function getMyProfile(req, res, next) {
  try {
    const user = await UserModel.findById(req.user.id).populate("assignedStoreId", "name slug address").lean();
    if (!user) {
      throw new AppError("User not found", 404, "USER_NOT_FOUND");
    }
    res.status(200).json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
}
async function updateMyProfile(req, res, next) {
  try {
    const { name, image } = req.body;
    const updated = await UserModel.findByIdAndUpdate(
      req.user.id,
      { $set: { name, image: image || void 0 } },
      { returnDocument: "after", runValidators: true }
    ).lean();
    if (!updated) {
      throw new AppError("User not found", 404, "USER_NOT_FOUND");
    }
    const db = mongoose13.connection.getClient().db();
    await db.collection("user").updateOne(
      { email: updated.email },
      { $set: { name: updated.name, image: updated.image ?? null } }
    );
    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

// src/routes/profile.routes.ts
var router10 = Router10();
router10.use(requireAuth);
router10.get("/", getMyProfile);
router10.patch("/", validateRequest({ body: updateProfileSchema }), updateMyProfile);
var profileRoutes = router10;

// src/routes/upload.routes.ts
import { Router as Router11 } from "express";
import multer2 from "multer";
var upload2 = multer2({
  storage: multer2.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (!file.mimetype.startsWith("image/")) {
      cb(new AppError("Only image files are allowed", 400, "INVALID_FILE_TYPE"));
      return;
    }
    cb(null, true);
  }
});
var uploadLimiter = createRateLimiter({ windowMs: 6e4, maxRequests: 15 });
var router11 = Router11();
router11.post(
  "/image",
  uploadLimiter,
  upload2.single("imageFile"),
  async (req, res, next) => {
    try {
      if (!req.file?.buffer) {
        throw new AppError("Image file is required", 400, "IMAGE_REQUIRED");
      }
      const url = await uploadImageBuffer(req.file.buffer, "greenbasket/avatars");
      res.status(200).json({ success: true, data: { url } });
    } catch (err) {
      next(err);
    }
  }
);
var uploadRoutes = router11;

// src/app.ts
function buildAllowedOrigins() {
  return env.CLIENT_URL.split(",").map((origin) => origin.trim()).filter(Boolean);
}
function createApp() {
  const app2 = express();
  const allowedOrigins = buildAllowedOrigins();
  app2.disable("x-powered-by");
  app2.use(requestIdMiddleware);
  app2.use(requestLogger);
  app2.use(helmet());
  app2.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin not allowed by CORS: ${origin}`));
      },
      credentials: true
    })
  );
  app2.use((req, res, next) => {
    if (req.path === "/api/auth" || req.path.startsWith("/api/auth/")) {
      void toNodeHandler(getAuth())(req, res);
      return;
    }
    next();
  });
  app2.use(express.json({ limit: "1mb" }));
  app2.use(express.urlencoded({ extended: true, limit: "1mb" }));
  app2.get("/", (_req, res) => {
    res.status(200).json({
      success: true,
      service: "greenbasket-server",
      status: "ok"
    });
  });
  app2.get("/health", (req, res) => {
    res.status(200).json({
      success: true,
      service: "greenbasket-server",
      environment: env.NODE_ENV,
      requestId: req.requestId,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app2.get("/ready", (req, res) => {
    const dbReady = isDatabaseReady();
    const statusCode = dbReady ? 200 : 503;
    res.status(statusCode).json({
      success: dbReady,
      database: dbReady ? "connected" : "disconnected",
      requestId: req.requestId,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app2.use("/api/categories", categoryRoutes);
  app2.use("/api/products", productRoutes);
  app2.use("/api/cart", cartRoutes);
  app2.use("/api/orders", orderRoutes);
  app2.use("/api/payments", paymentRoutes);
  app2.use("/api/profile", profileRoutes);
  app2.use("/api/admin", adminRoutes);
  app2.use("/api/manager", managerRoutes);
  app2.use("/api/messages", messageRoutes);
  app2.use("/api/ai", aiRoutes);
  app2.use("/api/upload", uploadRoutes);
  app2.use(notFoundHandler);
  app2.use(errorHandler);
  return app2;
}

// src/vercel.ts
var app = createApp();
async function handler(req, res) {
  await connectDatabase();
  return app(req, res);
}
export {
  handler as default
};
