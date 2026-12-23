import { describe, expect, it } from "vitest";
import { isAllowedPublicRole, validatePasswordPolicy } from "../validators/auth.validator";

describe("Auth registration policy", () => {
  it("enforces uppercase, lowercase, and minimum 6 characters", () => {
    expect(validatePasswordPolicy("Abc123").valid).toBe(true);
    expect(validatePasswordPolicy("abc123").valid).toBe(false);
    expect(validatePasswordPolicy("ABC123").valid).toBe(false);
    expect(validatePasswordPolicy("Abc12").valid).toBe(false);
  });

  it("allows only customer or store_manager for public registration", () => {
    expect(isAllowedPublicRole(undefined)).toBe(true);
    expect(isAllowedPublicRole("customer")).toBe(true);
    expect(isAllowedPublicRole("store_manager")).toBe(true);
    expect(isAllowedPublicRole("admin")).toBe(false);
  });
});
