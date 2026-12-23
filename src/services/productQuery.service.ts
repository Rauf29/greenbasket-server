import { Types } from "mongoose";
import { CategoryModel } from "../models/Category.model";

export interface ProductQueryInput {
  search?: string;
  category?: string;
  storeId?: string;
  minPrice?: string;
  maxPrice?: string;
  inStock?: string;
  discounted?: string;
  featured?: string;
  sort?: string;
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function buildProductFilter(
  query: ProductQueryInput,
): Promise<Record<string, unknown>> {
  const filter: Record<string, unknown> = {};

  if (query.search?.trim()) {
    const pattern = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$or = [{ name: pattern }, { description: pattern }, { unit: pattern }];
  }

  if (query.category?.trim()) {
    const cat = query.category.trim();
    if (Types.ObjectId.isValid(cat)) {
      filter.categoryId = new Types.ObjectId(cat);
    } else {
      const matched = await CategoryModel.findOne({ slug: cat.toLowerCase() }).select("_id").lean();
      filter.categoryId = matched?._id ?? new Types.ObjectId("000000000000000000000000");
    }
  }

  if (query.storeId?.trim() && Types.ObjectId.isValid(query.storeId.trim())) {
    filter.storeId = new Types.ObjectId(query.storeId.trim());
  }

  const min = query.minPrice !== undefined ? Number(query.minPrice) : NaN;
  const max = query.maxPrice !== undefined ? Number(query.maxPrice) : NaN;
  if (!Number.isNaN(min) || !Number.isNaN(max)) {
    const priceRange: Record<string, number> = {};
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

export function buildProductSort(sort?: string): Record<string, 1 | -1> {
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
