import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware } from "better-auth/api";
import mongoose from "mongoose";
import nodemailer from "nodemailer";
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
      async sendResetPassword({ user, url }) {
        if (env.SMTP_USER && env.SMTP_PASS) {
          const transporter = nodemailer.createTransport({
            service: "gmail",
            auth: {
              user: env.SMTP_USER.trim(),
              pass: env.SMTP_PASS.replace(/\s+/g, ""),
            },
          });
          const safeName = (user.name || "Customer")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
          await transporter.sendMail({
            from: `"GreenBasket" <${env.SMTP_USER.trim()}>`,
            to: user.email,
            subject: "Reset your GreenBasket password",
            text: `Hi ${user.name || "Customer"},\n\nReset your GreenBasket password using this link:\n${url}\n\nIf you did not request this, you can ignore this email.`,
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
            `,
          });
          return;
        }
        console.info(`[GreenBasket Auth] Password reset link for ${user.email}: ${url}`);
      },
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
