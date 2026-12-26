import { Router } from "express";
import {
  createMessageSchema,
  getUnreadMessageCount,
  listMessages,
  markMessagesRead,
  sendMessage,
} from "../controllers/message.controller";
import { requireAuth, requireRole } from "../middleware/requireAuth";
import { validateRequest } from "../middleware/validateRequest";

const router = Router();

router.use(requireAuth, requireRole("admin", "store_manager"));

router.get("/", listMessages);
router.get("/unread-count", getUnreadMessageCount);
router.patch("/read", markMessagesRead);
router.post("/", validateRequest({ body: createMessageSchema }), sendMessage);

export const messageRoutes = router;
