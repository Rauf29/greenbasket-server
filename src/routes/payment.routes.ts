import { Router } from "express";
import {
  cancelStripeSession,
  confirmStripeSession,
  failStripeSession,
} from "../controllers/payment.controller";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

router.use(requireAuth);

router.post("/confirm-session", confirmStripeSession);
router.post("/cancel-session", cancelStripeSession);
router.post("/fail-session", failStripeSession);

export const paymentRoutes = router;
