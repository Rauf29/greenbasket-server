import { NextFunction, Request, Response } from "express";
import { CategoryModel } from "../models/Category.model";
import { AppError } from "../utils/AppError";
import { toSlug } from "../utils/slug";

export async function listCategories(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const includeInactive = req.query.includeInactive === "true";
    const filter = includeInactive ? {} : { isActive: true };
    const categories = await CategoryModel.find(filter).sort({ name: 1 }).lean();

    res.status(200).json({
      success: true,
      data: categories,
    });
  } catch (err) {
    next(err);
  }
}

export async function createCategory(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { name, image, description, isActive } = req.body as {
      name: string;
      image?: string;
      description?: string;
      isActive?: boolean;
    };

    const slug = toSlug(name);
    const existing = await CategoryModel.findOne({ $or: [{ name }, { slug }] });
    if (existing) {
      throw new AppError("Category with this name already exists", 409, "DUPLICATE_CATEGORY");
    }

    const category = await CategoryModel.create({
      name,
      slug,
      image: image || undefined,
      description,
      isActive: isActive ?? true,
    });

    res.status(201).json({
      success: true,
      data: category,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateCategory(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = req.params;
    const body = req.body as {
      name?: string;
      image?: string;
      description?: string;
      isActive?: boolean;
    };

    const updateData: Record<string, unknown> = { ...body };
    if (body.name) {
      updateData.slug = toSlug(body.name);
    }

    const updated = await CategoryModel.findByIdAndUpdate(
      id,
      { $set: updateData },
      { returnDocument: "after", runValidators: true },
    );

    if (!updated) {
      throw new AppError("Category not found", 404, "CATEGORY_NOT_FOUND");
    }

    res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteCategory(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = req.params;
    const deleted = await CategoryModel.findByIdAndDelete(id);
    if (!deleted) {
      throw new AppError("Category not found", 404, "CATEGORY_NOT_FOUND");
    }

    res.status(200).json({
      success: true,
      message: "Category deleted",
    });
  } catch (err) {
    next(err);
  }
}
