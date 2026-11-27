import rateLimit from "express-rate-limit";

// Standard JSON error responder when rate limit is exceeded
const createRateLimitHandler = (message) => (req, res) => {
  return res.status(429).json({
    success: false,
    message: message || "Too many requests. Please try again later.",
  });
};

// 1. General API Rate Limiter
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 400, // 400 requests per IP per window
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler("Too many requests from this IP. Please slow down and try again later."),
});

// 2. Strict Authentication & Password Rate Limiter
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15, // 15 attempts per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler("Too many login or registration attempts. Please wait 15 minutes before trying again."),
});

// 3. Chat Message Rate Limiter
export const chatLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 40, // 40 messages per minute
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler("You are sending messages too quickly. Please pause for a moment."),
});

// 4. Purchase Requests & Reports Rate Limiter
export const actionLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 20, // 20 actions per 5 minutes
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler("Too many requests submitted. Please wait a few minutes before trying again."),
});

// 5. Chatbot Rate Limiter
export const botLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 30, // 30 prompts per 5 minutes
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler("Too many assistant requests. Please wait a moment before sending another prompt."),
});

