import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app";
import { buildPaginationMeta, parsePagination } from "../utils/pagination";

describe("Backend foundation", () => {
  it("attaches x-request-id header to responses", async () => {
    const app = createApp();
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(typeof res.headers["x-request-id"]).toBe("string");
    expect(res.headers["x-request-id"].length).toBeGreaterThanOrEqual(8);
  });

  it("returns JSON 404 for unknown routes", async () => {
    const app = createApp();
    const res = await request(app).get("/api/non-existent");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("returns 503 on /ready when database is disconnected", async () => {
    const app = createApp();
    const res = await request(app).get("/ready");
    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.database).toBe("disconnected");
  });

  it("parses pagination params and builds metadata safely", () => {
    const params = parsePagination({ page: "2", limit: "100" }, { maxLimit: 50 });
    expect(params).toEqual({ page: 2, limit: 50, skip: 50 });

    const meta = buildPaginationMeta(125, params.page, params.limit);
    expect(meta).toEqual({
      page: 2,
      limit: 50,
      totalItems: 125,
      totalPages: 3,
      hasNextPage: true,
      hasPrevPage: true,
    });
  });
});
