import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware } from "better-auth/api";
import mongoose from "mongoose";
import { UserModel } from "../models/User.model";
import { isAllowedPublicRole, validatePasswordPolicy } from "../validators/auth.validator";
import { env } from "./env";

function buildTrustedOrigins(): string[] {
  return env.CLIENT_URL.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function createAuthInstance() {
  const db = mongoose.connection.getClient().db();
  const isProd = env.NODE_ENV === "production";

  return betterAuth({
    database: mongodbAdapter(db),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL ?? `http://localhost:${env.PORT}`,
    trustedOrigins: buildTrustedOrigins(),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
    },
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          socialProviders: {
            google: {
              clientId: env.GOOGLE_CLIENT_ID,
              clientSecret: env.GOOGLE_CLIENT_SECRET,
            },
          },
        }
      : {}),
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "customer",
          input: true,
        },
        isActive: {
          type: "boolean",
          required: false,
          defaultValue: true,
          input: false,
        },
        assignedStoreId: {
          type: "string",
          required: false,
          input: false,
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email") {
          return;
        }
        const body = (ctx.body ?? {}) as Record<string, unknown>;
        const password = typeof body.password === "string" ? body.password : "";
        const pwdCheck = validatePasswordPolicy(password);
        if (!pwdCheck.valid) {
          throw new APIError("BAD_REQUEST", {
            message: pwdCheck.message ?? "Password does not meet policy requirements",
          });
        }
        if (!isAllowedPublicRole(body.role)) {
          throw new APIError("BAD_REQUEST", {
            message: "Public registration only allows customer or store_manager roles",
          });
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            const rawRole = (user as Record<string, unknown>).role;
            const safeRole = rawRole === "store_manager" ? "store_manager" : "customer";
            await UserModel.findOneAndUpdate(
              { email: user.email.toLowerCase() },
              {
                $setOnInsert: {
                  name: user.name,
                  email: user.email.toLowerCase(),
                  image: user.image ?? undefined,
                  role: safeRole,
                  isActive: true,
                  authUserId: user.id,
                },
              },
              { upsert: true, new: true },
            );
          },
        },
      },
    },
    advanced: {
      defaultCookieAttributes: {
        sameSite: isProd ? "none" : "lax",
        secure: isProd,
        httpOnly: true,
      },
    },
  });
}

export type AuthInstance = ReturnType<typeof createAuthInstance>;

let cachedAuth: AuthInstance | null = null;

export function getAuth(): AuthInstance {
  if (!cachedAuth) {
    cachedAuth = createAuthInstance();
  }
  return cachedAuth;
}
