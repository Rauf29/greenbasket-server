import { Router } from "express";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "../controllers/category.controller";
import { requireAuth, requireRole } from "../middleware/requireAuth";
import { validateRequest } from "../middleware/validateRequest";
import { createCategorySchema, updateCategorySchema } from "../validators/category.validator";

const router = Router();

router.get("/", listCategories);
router.post(
  "/",
  requireAuth,
  requireRole("admin", "store_manager"),
  validateRequest({ body: createCategorySchema }),
  createCategory,
);
router.patch(
  "/:id",
  requireAuth,
  requireRole("admin"),
  validateRequest({ body: updateCategorySchema }),
  updateCategory,
);
router.delete("/:id", requireAuth, requireRole("admin"), deleteCategory);

export const categoryRoutes = router;
