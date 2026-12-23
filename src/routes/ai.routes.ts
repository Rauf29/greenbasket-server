import { Router } from "express";
import { aiChatSchema, askGroceryAssistant } from "../controllers/ai.controller";
import { validateRequest } from "../middleware/validateRequest";

const router = Router();

router.post("/assistant", validateRequest({ body: aiChatSchema }), askGroceryAssistant);

export const aiRoutes = router;
