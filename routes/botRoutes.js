import express from "express";
import { handleBotChat } from "../controllers/botController.js";
import { botLimiter } from "../middleware/rateLimiter.js";

const router = express.Router();

// POST /api/bot/chat - Public endpoint for student marketplace concierge
router.post("/chat", botLimiter, handleBotChat);

export default router;
