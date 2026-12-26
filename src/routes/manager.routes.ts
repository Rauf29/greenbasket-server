import { Router } from "express";
import multer from "multer";
import {
  createManagerProduct,
  deleteManagerProduct,
  getManagerOverview,
  listManagerOrders,
  listManagerProducts,
  updateManagerOrderStatus,
  updateManagerProduct,
  updateOrderStatusSchema,
} from "../controllers/manager.controller";
import { requireAuth, requireRole } from "../middleware/requireAuth";
import { validateRequest } from "../middleware/validateRequest";
import { AppError } from "../utils/AppError";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (!file.mimetype.startsWith("image/")) {
      cb(new AppError("Only image files are allowed", 400, "INVALID_FILE_TYPE"));
      return;
    }
    cb(null, true);
  },
});

const router = Router();

router.use(requireAuth, requireRole("store_manager"));

router.get("/overview", getManagerOverview);
router.get("/products", listManagerProducts);
router.post("/products", upload.single("imageFile"), createManagerProduct);
router.patch("/products/:id", upload.single("imageFile"), updateManagerProduct);
router.delete("/products/:id", deleteManagerProduct);
router.get("/orders", listManagerOrders);
router.patch(
  "/orders/:id/status",
  validateRequest({ body: updateOrderStatusSchema }),
  updateManagerOrderStatus,
);

export const managerRoutes = router;
