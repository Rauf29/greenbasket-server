import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import { PlatformSettingsModel } from "../models/PlatformSettings.model";
import { ProductModel } from "../models/Product.model";
import {
  canCustomerCancelOrder,
  canTransitionOrderStatus,
  getAllowedNextStatuses,
} from "../utils/orderStateMachine";

describe("Data Models & Order State Machine", () => {
  it("validates order status transitions", () => {
    expect(canTransitionOrderStatus("pending", "confirmed")).toBe(true);
    expect(canTransitionOrderStatus("pending", "delivered")).toBe(false);
    expect(canTransitionOrderStatus("delivered", "cancelled")).toBe(false);
    expect(getAllowedNextStatuses("out_for_delivery")).toEqual(["delivered"]);
  });

  it("allows customer cancellation only for pending or confirmed orders", () => {
    expect(canCustomerCancelOrder("pending")).toBe(true);
    expect(canCustomerCancelOrder("confirmed")).toBe(true);
    expect(canCustomerCancelOrder("processing")).toBe(false);
    expect(canCustomerCancelOrder("delivered")).toBe(false);
  });

  it("rejects discountPrice >= regular price on ProductModel", async () => {
    const product = new ProductModel({
      name: "Fresh Tomato",
      slug: "fresh-tomato",
      description: "Organic red tomatoes",
      image: "https://example.com/tomato.jpg",
      categoryId: new Types.ObjectId(),
      storeId: new Types.ObjectId(),
      unit: "1 kg",
      price: 100,
      discountPrice: 120,
      stock: 20,
    });

    await expect(product.validate()).rejects.toThrow(/discountPrice/);
  });

  it("defaults PlatformSettingsModel to BDT currency", () => {
    const settings = new PlatformSettingsModel({});
    expect(settings.currency).toBe("BDT");
    expect(settings.currencySymbol).toBe("৳");
    expect(settings.deliveryFee).toBe(60);
    expect(settings.lowStockThreshold).toBe(10);
  });
});
