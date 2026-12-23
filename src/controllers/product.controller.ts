import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import "../models/Category.model";
import { ProductModel } from "../models/Product.model";
import "../models/Store.model";
import {
  buildProductFilter,
  buildProductSort,
  ProductQueryInput,
} from "../services/productQuery.service";
import { AppError } from "../utils/AppError";
import { buildPaginationMeta, parsePagination } from "../utils/pagination";

export async function listProducts(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as ProductQueryInput & { page?: string; limit?: string };
    const { page, limit, skip } = parsePagination(query, { limit: 12, maxLimit: 48 });

    const filter = await buildProductFilter(query);
    const sort = buildProductSort(query.sort);

    const [products, totalItems] = await Promise.all([
      ProductModel.find(filter)
        .populate("categoryId", "name slug")
        .populate("storeId", "name slug address")
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      ProductModel.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: products,
      pagination: buildPaginationMeta(totalItems, page, limit),
    });
  } catch (err) {
    next(err);
  }
}

export async function getProductDetails(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const idOrSlug = String(req.params.idOrSlug ?? "").trim();
    const filter = Types.ObjectId.isValid(idOrSlug)
      ? { _id: new Types.ObjectId(idOrSlug) }
      : { slug: idOrSlug.toLowerCase() };

    const product = await ProductModel.findOne(filter)
      .populate("categoryId", "name slug")
      .populate("storeId", "name slug address phone")
      .lean();

    if (!product) {
      throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
    }

    res.status(200).json({
      success: true,
      data: product,
    });
  } catch (err) {
    next(err);
  }
}
