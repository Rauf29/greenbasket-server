import { Router } from "express";
import {
  getMyProfile,
  updateMyProfile,
  updateProfileSchema,
} from "../controllers/profile.controller";
import { requireAuth } from "../middleware/requireAuth";
import { validateRequest } from "../middleware/validateRequest";

const router = Router();

router.use(requireAuth);

router.get("/", getMyProfile);
router.patch("/", validateRequest({ body: updateProfileSchema }), updateMyProfile);

export const profileRoutes = router;
