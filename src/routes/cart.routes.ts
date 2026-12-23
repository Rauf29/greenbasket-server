import { Router } from "express";
import {
  addCartItem,
  clearCart,
  getCart,
  removeCartItem,
  updateCartItem,
} from "../controllers/cart.controller";
import { requireAuth } from "../middleware/requireAuth";
import { validateRequest } from "../middleware/validateRequest";
import { addCartItemSchema, updateCartItemSchema } from "../validators/cart.validator";

const router = Router();

router.use(requireAuth);

router.get("/", getCart);
router.post("/items", validateRequest({ body: addCartItemSchema }), addCartItem);
router.patch("/items/:productId", validateRequest({ body: updateCartItemSchema }), updateCartItem);
router.delete("/items/:productId", removeCartItem);
router.delete("/", clearCart);

export const cartRoutes = router;
