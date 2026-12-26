import { NextFunction, Request, Response, Router } from "express";
import multer from "multer";
import { createRateLimiter } from "../middleware/rateLimit";
import { uploadImageBuffer } from "../services/cloudinary.service";
import { AppError } from "../utils/AppError";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (!file.mimetype.startsWith("image/")) {
      cb(new AppError("Only image files are allowed", 400, "INVALID_FILE_TYPE"));
      return;
    }
    cb(null, true);
  },
});

const uploadLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15 });
const router = Router();

router.post(
  "/image",
  uploadLimiter,
  upload.single("imageFile"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file?.buffer) {
        throw new AppError("Image file is required", 400, "IMAGE_REQUIRED");
      }
      const url = await uploadImageBuffer(req.file.buffer, "greenbasket/avatars");
      res.status(200).json({ success: true, data: { url } });
    } catch (err) {
      next(err);
    }
  },
);

export const uploadRoutes = router;
