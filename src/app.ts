import cors from "cors";
import express, { Express, Request, Response } from "express";
import helmet from "helmet";
import { env } from "./config/env";

export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      service: "greenbasket-server",
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    });
  });

  return app;
}
