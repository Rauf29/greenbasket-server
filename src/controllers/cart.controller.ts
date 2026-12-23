import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { CartModel } from "../models/Cart.model";
import { ProductModel } from "../models/Product.model";
import "../models/Store.model";
import { AppError } from "../utils/AppError";

interface PopulatedCartProduct {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  image: string;
  unit: string;
  price: number;
  discountPrice?: number | null;
  stock: number;
  isAvailable: boolean;
  storeId?: { _id: Types.ObjectId; name: string; slug?: string } | null;
}

async function formatUserCart(userId: string) {
  const cart = await CartModel.findOne({ userId: new Types.ObjectId(userId) })
    .populate({
      path: "items.productId",
      select: "name slug image unit price discountPrice stock isAvailable storeId",
      populate: { path: "storeId", select: "name slug" },
    })
    .lean();

  if (!cart) {
    return {
      items: [],
      totalQuantity: 0,
      subtotal: 0,
    };
  }

  let totalQuantity = 0;
  let subtotal = 0;

  const items = (
    (cart.items ?? []) as Array<{
      productId: unknown;
      storeId: Types.ObjectId;
      quantity: number;
    }>
  )
    .map((entry) => {
      const prod = entry.productId as PopulatedCartProduct | null;
      if (!prod || !prod._id) return null;

      const hasDiscount =
        typeof prod.discountPrice === "number" &&
        prod.discountPrice > 0 &&
        prod.discountPrice < prod.price;
      const effectivePrice = hasDiscount ? (prod.discountPrice as number) : prod.price;
      const lineTotal = effectivePrice * entry.quantity;

      totalQuantity += entry.quantity;
      subtotal += lineTotal;

      return {
        productId: String(prod._id),
        name: prod.name,
        slug: prod.slug,
        image: prod.image,
        unit: prod.unit,
        price: prod.price,
        discountPrice: prod.discountPrice ?? null,
        effectivePrice,
        stock: prod.stock,
        isAvailable: prod.isAvailable,
        storeId: prod.storeId?._id ? String(prod.storeId._id) : String(entry.storeId),
        storeName: prod.storeId?.name ?? "GreenBasket Store",
        quantity: entry.quantity,
        lineTotal,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return {
    items,
    totalQuantity,
    subtotal,
  };
}

export async function getCart(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await formatUserCart(req.user!.id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function addCartItem(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { productId, quantity } = req.body as { productId: string; quantity: number };

    if (!Types.ObjectId.isValid(productId)) {
      throw new AppError("Invalid product ID", 400, "INVALID_PRODUCT_ID");
    }

    const product = await ProductModel.findById(productId);
    if (!product || !product.isAvailable || product.stock <= 0) {
      throw new AppError("This product is currently out of stock", 409, "OUT_OF_STOCK");
    }

    const userObjectId = new Types.ObjectId(req.user!.id);
    let cart = await CartModel.findOne({ userId: userObjectId });

    if (!cart) {
      if (quantity > product.stock) {
        throw new AppError(`Only ${product.stock} available in stock`, 409, "INSUFFICIENT_STOCK");
      }
      cart = await CartModel.create({
        userId: userObjectId,
        items: [{ productId: product._id, storeId: product.storeId, quantity }],
      });
    } else {
      const existing = cart.items.find(
        (item: { productId: Types.ObjectId }) => String(item.productId) === String(product._id),
      );
      const nextQty = (existing ? existing.quantity : 0) + quantity;
      if (nextQty > product.stock) {
        throw new AppError(`Only ${product.stock} available in stock`, 409, "INSUFFICIENT_STOCK");
      }
      if (existing) {
        existing.quantity = nextQty;
      } else {
        cart.items.push({ productId: product._id, storeId: product.storeId, quantity });
      }
      await cart.save();
    }

    const data = await formatUserCart(req.user!.id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateCartItem(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const productId = String(req.params.productId ?? "");
    const { quantity } = req.body as { quantity: number };

    if (!Types.ObjectId.isValid(productId)) {
      throw new AppError("Invalid product ID", 400, "INVALID_PRODUCT_ID");
    }

    const product = await ProductModel.findById(productId);
    if (!product || !product.isAvailable || product.stock < quantity) {
      throw new AppError(
        `Only ${product?.stock ?? 0} available in stock`,
        409,
        "INSUFFICIENT_STOCK",
      );
    }

    const cart = await CartModel.findOne({ userId: new Types.ObjectId(req.user!.id) });
    if (!cart) {
      throw new AppError("Cart not found", 404, "CART_NOT_FOUND");
    }

    const item = cart.items.find(
      (entry: { productId: Types.ObjectId }) => String(entry.productId) === productId,
    );
    if (!item) {
      throw new AppError("Item not found in cart", 404, "CART_ITEM_NOT_FOUND");
    }

    item.quantity = quantity;
    await cart.save();

    const data = await formatUserCart(req.user!.id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function removeCartItem(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const productId = String(req.params.productId ?? "");
    if (!Types.ObjectId.isValid(productId)) {
      throw new AppError("Invalid product ID", 400, "INVALID_PRODUCT_ID");
    }

    await CartModel.updateOne(
      { userId: new Types.ObjectId(req.user!.id) },
      { $pull: { items: { productId: new Types.ObjectId(productId) } } },
    );

    const data = await formatUserCart(req.user!.id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function clearCart(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await CartModel.updateOne(
      { userId: new Types.ObjectId(req.user!.id) },
      { $set: { items: [] } },
    );
    res.status(200).json({
      success: true,
      data: { items: [], totalQuantity: 0, subtotal: 0 },
    });
  } catch (err) {
    next(err);
  }
}
