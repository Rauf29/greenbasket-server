import { z } from "zod";

export const createCategorySchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters").max(80),
  image: z.string().url("Image must be a valid URL").optional().or(z.literal("")),
  description: z.string().trim().max(300).optional(),
  isActive: z.boolean().optional(),
});

export const updateCategorySchema = createCategorySchema.partial();
