import { Router } from "express";
import { aiChatSchema, askGroceryAssistant } from "../controllers/ai.controller";
import { createRateLimiter } from "../middleware/rateLimit";
import { validateRequest } from "../middleware/validateRequest";

const router = Router();
const aiLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 20 });

router.post("/assistant", aiLimiter, validateRequest({ body: aiChatSchema }), askGroceryAssistant);

export const aiRoutes = router;
