import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express, { Express, Request, Response } from "express";
import helmet from "helmet";
import { getAuth } from "./config/auth";
import { isDatabaseReady } from "./config/db";
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { requestIdMiddleware } from "./middleware/requestId";
import { requestLogger } from "./middleware/requestLogger";
import { adminRoutes } from "./routes/admin.routes";
import { aiRoutes } from "./routes/ai.routes";
import { cartRoutes } from "./routes/cart.routes";
import { categoryRoutes } from "./routes/category.routes";
import { managerRoutes } from "./routes/manager.routes";
import { messageRoutes } from "./routes/message.routes";
import { orderRoutes } from "./routes/order.routes";
import { paymentRoutes } from "./routes/payment.routes";
import { productRoutes } from "./routes/product.routes";
import { profileRoutes } from "./routes/profile.routes";
import { uploadRoutes } from "./routes/upload.routes";

function buildAllowedOrigins(): string[] {
  return env.CLIENT_URL.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function createApp(): Express {
  const app = express();
  const allowedOrigins = buildAllowedOrigins();

  app.disable("x-powered-by");
  app.use(requestIdMiddleware);
  app.use(requestLogger);
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin not allowed by CORS: ${origin}`));
      },
      credentials: true,
    }),
  );

  // Mount Better Auth before express.json() so it can read the raw request stream
  app.use((req: Request, res: Response, next) => {
    if (req.path === "/api/auth" || req.path.startsWith("/api/auth/")) {
      void toNodeHandler(getAuth())(req, res);
      return;
    }
    next();
  });

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  app.get("/", (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      service: "greenbasket-server",
      status: "ok",
    });
  });

  app.get("/health", (req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      service: "greenbasket-server",
      environment: env.NODE_ENV,
      requestId: req.requestId,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/ready", (req: Request, res: Response) => {
    const dbReady = isDatabaseReady();
    const statusCode = dbReady ? 200 : 503;
    res.status(statusCode).json({
      success: dbReady,
      database: dbReady ? "connected" : "disconnected",
      requestId: req.requestId,
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/categories", categoryRoutes);
  app.use("/api/products", productRoutes);
  app.use("/api/cart", cartRoutes);
  app.use("/api/orders", orderRoutes);
  app.use("/api/payments", paymentRoutes);
  app.use("/api/profile", profileRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/manager", managerRoutes);
  app.use("/api/messages", messageRoutes);
  app.use("/api/ai", aiRoutes);
  app.use("/api/upload", uploadRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
