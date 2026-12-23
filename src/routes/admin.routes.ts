import { Router } from "express";
import {
  createStore,
  createStoreSchema,
  getAdminOverview,
  getPlatformSettings,
  listAdminStores,
  listAdminTransactions,
  listStoreManagers,
  toggleManagerStatusSchema,
  updateManagerStatus,
  updatePlatformSettings,
  updateSettingsSchema,
} from "../controllers/admin.controller";
import { requireAuth, requireRole } from "../middleware/requireAuth";
import { validateRequest } from "../middleware/validateRequest";

const router = Router();

router.use(requireAuth, requireRole("admin"));

router.get("/overview", getAdminOverview);
router.get("/managers", listStoreManagers);
router.patch(
  "/managers/:id/status",
  validateRequest({ body: toggleManagerStatusSchema }),
  updateManagerStatus,
);
router.get("/stores", listAdminStores);
router.post("/stores", validateRequest({ body: createStoreSchema }), createStore);
router.get("/transactions", listAdminTransactions);
router.get("/settings", getPlatformSettings);
router.patch("/settings", validateRequest({ body: updateSettingsSchema }), updatePlatformSettings);

export const adminRoutes = router;
