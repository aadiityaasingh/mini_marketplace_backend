import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import {
  getPlatformStats,
  getAllUsers,
  updateUserRole,
  toggleBanUser,
  deleteUser,
  getAllListings,
  adminRemoveListing,
  adminRestoreListing,
  toggleFeaturedListing,
  getAllReports,
  resolveReport,
} from "../controllers/adminController.js";

const router = express.Router();

// Enforce authentication & admin role across all admin routes
router.use(protect, authorizeRoles("admin"));

// Statistics & Analytics
router.get("/stats", getPlatformStats);

// User Management
router.get("/users", getAllUsers);
router.patch("/users/:id/role", updateUserRole);
router.patch("/users/:id/ban", toggleBanUser);
router.delete("/users/:id", deleteUser);

// Listing Moderation
router.get("/listings", getAllListings);
router.patch("/listings/:id/remove", adminRemoveListing);
router.patch("/listings/:id/restore", adminRestoreListing);
router.patch("/listings/:id/feature", toggleFeaturedListing);

// Report Moderation
router.get("/reports", getAllReports);
router.patch("/reports/:id/resolve", resolveReport);

export default router;
