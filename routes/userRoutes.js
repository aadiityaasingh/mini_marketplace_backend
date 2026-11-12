import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { uploadAvatar } from "../middleware/uploadMiddleware.js";
import {
  getMyProfile,
  updateProfile,
  updateAvatar,
  removeAvatar,
  changePassword,
  getPublicProfile,
} from "../controllers/userController.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { authLimiter } from "../middleware/rateLimiter.js";
import { validateChangePassword } from "../middleware/validationMiddleware.js";

const router = express.Router();

// Authenticated current user routes
router.get("/me", protect, getMyProfile);
router.patch("/me", protect, updateProfile);
router.patch("/me/avatar", protect, uploadAvatar, updateAvatar);
router.delete("/me/avatar", protect, removeAvatar);
router.patch("/me/password", protect, authLimiter, validateChangePassword, changePassword);

// Admin test route (must be before /:id)
router.get(
  "/admin-test",
  protect,
  authorizeRoles("admin"),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Welcome, admin!",
    });
  }
);

// Public profile route for viewing seller details
router.get("/:id", getPublicProfile);

export default router;
