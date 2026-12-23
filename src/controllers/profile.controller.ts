import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { UserModel } from "../models/User.model";
import { AppError } from "../utils/AppError";

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  image: z.string().url("Image must be a valid URL").optional().or(z.literal("")),
});

export async function getMyProfile(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = await UserModel.findById(req.user!.id)
      .populate("assignedStoreId", "name slug address")
      .lean();
    if (!user) {
      throw new AppError("User not found", 404, "USER_NOT_FOUND");
    }
    res.status(200).json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
}

export async function updateMyProfile(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { name, image } = req.body as { name: string; image?: string };
    const updated = await UserModel.findByIdAndUpdate(
      req.user!.id,
      { $set: { name, image: image || undefined } },
      { returnDocument: "after", runValidators: true },
    ).lean();

    if (!updated) {
      throw new AppError("User not found", 404, "USER_NOT_FOUND");
    }

    const db = mongoose.connection.getClient().db();
    await db
      .collection("user")
      .updateOne(
        { email: updated.email },
        { $set: { name: updated.name, image: updated.image ?? null } },
      );

    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}
