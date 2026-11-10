import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import {
  createPurchaseRequest,
  getReceivedRequests,
  getSentRequests,
  checkBuyerRequestStatus,
  acceptRequest,
  rejectRequest,
  cancelRequest,
  completeRequest,
} from "../controllers/requestController.js";
import { actionLimiter } from "../middleware/rateLimiter.js";
import { validatePurchaseRequestInput } from "../middleware/validationMiddleware.js";

const router = express.Router();

router.use(protect);

router.post("/", actionLimiter, validatePurchaseRequestInput, createPurchaseRequest);
router.get("/received", getReceivedRequests);
router.get("/sent", getSentRequests);
router.get("/product/:productId/status", checkBuyerRequestStatus);

router.patch("/:id/accept", acceptRequest);
router.patch("/:id/reject", rejectRequest);
router.patch("/:id/cancel", cancelRequest);
router.patch("/:id/complete", completeRequest);

export default router;
