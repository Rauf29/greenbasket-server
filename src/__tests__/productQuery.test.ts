import { describe, expect, it } from "vitest";
import { buildProductFilter, buildProductSort } from "../services/productQuery.service";

describe("Product query builder", () => {
  it("builds search, price range, inStock, discounted, and featured filters", async () => {
    const filter = await buildProductFilter({
      search: "apple",
      minPrice: "50",
      maxPrice: "200",
      inStock: "true",
      discounted: "true",
      featured: "true",
    });

    expect(filter.$or).toHaveLength(3);
    expect(filter.price).toEqual({ $gte: 50, $lte: 200 });
    expect(filter.stock).toEqual({ $gt: 0 });
    expect(filter.isAvailable).toBe(true);
    expect(filter.discountPrice).toEqual({ $ne: null, $gt: 0 });
    expect(filter.isFeatured).toBe(true);
  });

  it("maps sort options safely", () => {
    expect(buildProductSort("price_asc")).toEqual({ price: 1, createdAt: -1 });
    expect(buildProductSort("price_desc")).toEqual({ price: -1, createdAt: -1 });
    expect(buildProductSort("name_asc")).toEqual({ name: 1 });
    expect(buildProductSort(undefined)).toEqual({ createdAt: -1 });
  });
});
