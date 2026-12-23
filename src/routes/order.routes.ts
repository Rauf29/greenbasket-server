import { Router } from "express";
import {
  cancelMyOrder,
  getCheckoutPreview,
  getCustomerOverview,
  getMyOrders,
  submitCheckout,
} from "../controllers/order.controller";
import { requireAuth } from "../middleware/requireAuth";
import { validateRequest } from "../middleware/validateRequest";
import { checkoutSchema } from "../validators/order.validator";

const router = Router();

router.use(requireAuth);

router.get("/customer-overview", getCustomerOverview);
router.get("/checkout-preview", getCheckoutPreview);
router.post("/checkout", validateRequest({ body: checkoutSchema }), submitCheckout);
router.get("/my", getMyOrders);
router.patch("/:id/cancel", cancelMyOrder);

export const orderRoutes = router;
