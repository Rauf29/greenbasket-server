import "dotenv/config";
import mongoose from "mongoose";
import { getAuth } from "../config/auth";
import { connectDatabase, disconnectDatabase } from "../config/db";
import { PlatformSettingsModel } from "../models/PlatformSettings.model";
import { UserModel } from "../models/User.model";
import { validatePasswordPolicy } from "../validators/auth.validator";

async function seedAdmin(): Promise<void> {
  const name = process.env.SEED_ADMIN_NAME?.trim() || "GreenBasket Admin";
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error("SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in .env");
  }

  const pwdCheck = validatePasswordPolicy(password);
  if (!pwdCheck.valid) {
    throw new Error(`SEED_ADMIN_PASSWORD is weak: ${pwdCheck.message}`);
  }

  await connectDatabase();

  const existing = await UserModel.findOne({ email });
  if (!existing) {
    const auth = getAuth();
    await auth.api.signUpEmail({
      body: {
        name,
        email,
        password,
      },
    });
  }

  // Promote user to admin in both Better Auth user collection and Mongoose UserModel
  const db = mongoose.connection.getClient().db();
  await db
    .collection("user")
    .updateOne({ email }, { $set: { role: "admin", isActive: true } });

  await UserModel.findOneAndUpdate(
    { email },
    { $set: { name, role: "admin", isActive: true } },
    { upsert: true, new: true },
  );

  // Ensure default platform settings document exists (BDT default)
  await PlatformSettingsModel.findOneAndUpdate(
    { key: "default" },
    { $setOnInsert: { key: "default", currency: "BDT", currencySymbol: "৳" } },
    { upsert: true, new: true },
  );

  console.log(`[seed:admin] Admin account ready for ${email}`);
  await disconnectDatabase();
}

seedAdmin().catch(async (err) => {
  console.error("[seed:admin] Failed:", err instanceof Error ? err.message : err);
  await disconnectDatabase();
  process.exit(1);
});
