import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { createReport } from "../controllers/reportController.js";
import { actionLimiter } from "../middleware/rateLimiter.js";
import { validateReportInput } from "../middleware/validationMiddleware.js";

const router = express.Router();

router.post("/", protect, actionLimiter, validateReportInput, createReport);

export default router;
