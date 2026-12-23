import { z } from "zod";

export const PUBLIC_SIGNUP_ROLES = ["customer", "store_manager"] as const;

export const passwordPolicySchema = z
  .string()
  .min(6, "Password must be at least 6 characters long")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter");

export const publicSignupSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.string().trim().email("Valid email is required"),
  password: passwordPolicySchema,
  image: z.string().url("Photo URL must be a valid URL").optional().or(z.literal("")),
  role: z.enum(PUBLIC_SIGNUP_ROLES).default("customer"),
});

export function validatePasswordPolicy(password: string): { valid: boolean; message?: string } {
  const result = passwordPolicySchema.safeParse(password);
  if (result.success) {
    return { valid: true };
  }
  return { valid: false, message: result.error.issues[0]?.message ?? "Invalid password" };
}

export function isAllowedPublicRole(role: unknown): role is "customer" | "store_manager" {
  return role === undefined || role === "customer" || role === "store_manager";
}
