import { Router } from "express";
import { getProductDetails, listProducts } from "../controllers/product.controller";

const router = Router();

router.get("/", listProducts);
router.get("/:idOrSlug", getProductDetails);

export const productRoutes = router;
