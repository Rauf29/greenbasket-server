import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { MessageModel } from "../models/Message.model";
import { StoreModel } from "../models/Store.model";
import { UserModel } from "../models/User.model";
import { AppError } from "../utils/AppError";

export const createMessageSchema = z.object({
  storeId: z.string().optional(),
  orderNumber: z.string().trim().max(60).optional(),
  message: z.string().trim().min(1, "Message cannot be empty").max(1000),
});

export async function listMessages(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.user!.id;
    const role = req.user!.role;
    const filter: Record<string, unknown> = {};

    if (role === "store_manager") {
      const manager = await UserModel.findById(userId).select("assignedStoreId").lean<{
        assignedStoreId?: Types.ObjectId | null;
      }>();
      if (!manager?.assignedStoreId) {
        res.status(200).json({ success: true, data: [] });
        return;
      }
      filter.storeId = manager.assignedStoreId;
    } else if (role === "admin") {
      const storeId = typeof req.query.storeId === "string" ? req.query.storeId.trim() : "";
      if (storeId && Types.ObjectId.isValid(storeId)) {
        filter.storeId = new Types.ObjectId(storeId);
      }
    }

    const messages = await MessageModel.find(filter)
      .populate("senderId", "name role")
      .populate("storeId", "name")
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();

    res.status(200).json({ success: true, data: messages });
  } catch (err) {
    next(err);
  }
}

export async function sendMessage(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.user!.id;
    const role = req.user!.role;
    const { storeId: requestedStoreId, orderNumber, message } = req.body as {
      storeId?: string;
      orderNumber?: string;
      message: string;
    };

    let targetStoreId: Types.ObjectId;

    if (role === "store_manager") {
      const manager = await UserModel.findById(userId).select("assignedStoreId").lean<{
        assignedStoreId?: Types.ObjectId | null;
      }>();
      if (!manager?.assignedStoreId) {
        throw new AppError(
          "No store is assigned to your manager account yet",
          400,
          "NO_ASSIGNED_STORE",
        );
      }
      targetStoreId = manager.assignedStoreId;
    } else {
      if (!requestedStoreId || !Types.ObjectId.isValid(requestedStoreId)) {
        throw new AppError("Please select a valid store to message", 400, "INVALID_STORE_ID");
      }
      const storeExists = await StoreModel.exists({ _id: new Types.ObjectId(requestedStoreId) });
      if (!storeExists) {
        throw new AppError("Store not found", 404, "STORE_NOT_FOUND");
      }
      targetStoreId = new Types.ObjectId(requestedStoreId);
    }

    const created = await MessageModel.create({
      storeId: targetStoreId,
      senderId: new Types.ObjectId(userId),
      senderRole: role === "admin" ? "admin" : "store_manager",
      orderNumber: orderNumber?.trim() || undefined,
      message: message.trim(),
      readByAdmin: role === "admin",
      readByManager: role === "store_manager",
    });

    const populated = await MessageModel.findById(created._id)
      .populate("senderId", "name role")
      .populate("storeId", "name")
      .lean();

    res.status(201).json({ success: true, data: populated });
  } catch (err) {
    next(err);
  }
}

export async function getUnreadMessageCount(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.user!.id;
    const role = req.user!.role;

    if (role === "admin") {
      const count = await MessageModel.countDocuments({
        senderRole: "store_manager",
        readByAdmin: false,
      });
      res.status(200).json({ success: true, data: { count } });
      return;
    }

    const manager = await UserModel.findById(userId).select("assignedStoreId").lean<{
      assignedStoreId?: Types.ObjectId | null;
    }>();
    if (!manager?.assignedStoreId) {
      res.status(200).json({ success: true, data: { count: 0 } });
      return;
    }

    const count = await MessageModel.countDocuments({
      storeId: manager.assignedStoreId,
      senderRole: "admin",
      readByManager: false,
    });
    res.status(200).json({ success: true, data: { count } });
  } catch (err) {
    next(err);
  }
}

export async function markMessagesRead(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.user!.id;
    const role = req.user!.role;

    if (role === "admin") {
      const storeId =
        typeof req.body?.storeId === "string" ? req.body.storeId.trim() : "";
      const filter: Record<string, unknown> = {
        senderRole: "store_manager",
        readByAdmin: false,
      };
      if (storeId && Types.ObjectId.isValid(storeId)) {
        filter.storeId = new Types.ObjectId(storeId);
      }
      await MessageModel.updateMany(filter, { $set: { readByAdmin: true } });
      res.status(200).json({ success: true });
      return;
    }

    const manager = await UserModel.findById(userId).select("assignedStoreId").lean<{
      assignedStoreId?: Types.ObjectId | null;
    }>();
    if (manager?.assignedStoreId) {
      await MessageModel.updateMany(
        {
          storeId: manager.assignedStoreId,
          senderRole: "admin",
          readByManager: false,
        },
        { $set: { readByManager: true } },
      );
    }
    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
}
