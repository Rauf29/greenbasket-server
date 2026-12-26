import { Router } from "express";
import {
  approveRefundRequest,
  createStore,
  createStoreSchema,
  getAdminOverview,
  getPlatformSettings,
  listAdminOrders,
  listAdminStores,
  listAdminTransactions,
  listRefundRequests,
  listStoreManagers,
  rejectRefundRequest,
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
router.get("/orders", listAdminOrders);
router.get("/transactions", listAdminTransactions);
router.get("/refunds", listRefundRequests);
router.post("/refunds/:orderId/approve", approveRefundRequest);
router.post("/refunds/:orderId/reject", rejectRefundRequest);
router.get("/settings", getPlatformSettings);
router.patch("/settings", validateRequest({ body: updateSettingsSchema }), updatePlatformSettings);

export const adminRoutes = router;
