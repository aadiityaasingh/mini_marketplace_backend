import "dotenv/config";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import express from "express";
import http from "http";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { Server } from "socket.io";

import connectDB from "./config/db.js";
import Conversation from "./models/conversation.js";
import logger from "./utils/logger.js";

import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import wishlistRoutes from "./routes/wishlistRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import requestRoutes from "./routes/requestRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import botRoutes from "./routes/botRoutes.js";

import { sanitizeInput } from "./middleware/sanitizationMiddleware.js";
import { apiLimiter } from "./middleware/rateLimiter.js";
import { notFoundHandler, errorHandler } from "./middleware/errorMiddleware.js";

// Catch early unhandled exceptions before server initializes
process.on("uncaughtException", (err) => {
  logger.error("UNCAUGHT EXCEPTION! Shutting down process...", err);
  process.exit(1);
});

const app = express();

// Create one HTTP server for Express and Socket.IO.
const httpServer = http.createServer(app);

// CORS configuration supporting local development and production client origins
const clientUrls = (process.env.CLIENT_URL || "")
  .split(",")
  .map((u) => u.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const allowedOrigins = [
  ...clientUrls,
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:3000",
];

const isOriginAllowed = (origin) => {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  if (origin.endsWith(".vercel.app")) return true;
  return false;
};

const corsOptions = {
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS policy violation: Origin '${origin}' is not authorized.`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
  maxAge: 86400,
};

// Initialize Socket.IO with origin whitelist
const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Socket CORS rejected"));
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE"],
  },
});

// Make Socket.IO accessible inside Express controllers via req.app.get("io").
app.set("io", io);

/* Authenticate Socket.IO connections using JWT */
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error("Authentication required."));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      issuer: "mit-mini-market",
      audience: "mit-mini-market-users",
    });

    if (!decoded.userId) {
      return next(new Error("Invalid authentication token."));
    }

    socket.data.user = {
      id: decoded.userId,
      role: decoded.role,
    };

    next();
  } catch (error) {
    next(new Error("Invalid or expired authentication token."));
  }
});

/* Allow authenticated users to join their rooms and conversations */
io.on("connection", (socket) => {
  logger.info(`Socket connected: ${socket.id} (User: ${socket.data?.user?.id})`);
  socket.join(`user:${socket.data.user.id}`);
  socket.join(String(socket.data.user.id));

  socket.on("join-conversation", async (conversationId, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};

    try {
      if (!mongoose.isValidObjectId(conversationId)) {
        return reply({
          success: false,
          message: "Invalid conversation ID.",
        });
      }

      const userId = socket.data.user.id;

      const conversation = await Conversation.findOne({
        _id: conversationId,
        $or: [{ buyer: userId }, { seller: userId }],
      }).select("_id");

      if (!conversation) {
        return reply({
          success: false,
          message: "You are not a participant in this conversation.",
        });
      }

      const room = `conversation:${conversation._id.toString()}`;
      await socket.join(room);

      reply({
        success: true,
        message: "Joined conversation room.",
      });
    } catch (error) {
      logger.error("Join conversation error:", error);
      reply({
        success: false,
        message: "Unable to join conversation room.",
      });
    }
  });

  socket.on("disconnect", () => {
    logger.info(`Socket disconnected: ${socket.id}`);
  });
});

// Security & Parsing Middlewares
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors(corsOptions));
app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: true, limit: "20kb" }));
app.use(sanitizeInput);
app.use(morgan("dev"));

// Apply general API rate limiter to all API endpoints
app.use("/api", apiLimiter);

// API Health Check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Campus Marketplace API is running smoothly",
    timestamp: new Date().toISOString(),
  });
});

// Mount Resource Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/products", productRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/chats", chatRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/requests", requestRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/bot", botRoutes);

// Catch 404 for unhandled routes
app.use(notFoundHandler);

// Centralized Global Error Handler
app.use(errorHandler);

// Server Startup
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();

    httpServer.listen(PORT, () => {
      logger.info(`Server running on http://localhost:${PORT}`);
      logger.info("Socket.IO initialized successfully.");
    });
  } catch (error) {
    logger.error("Server startup failed:", error);
    process.exit(1);
  }
};

// Handle unhandled Promise rejections
process.on("unhandledRejection", (err) => {
  logger.error("UNHANDLED REJECTION! Shutting down server...", err);
  httpServer.close(() => {
    process.exit(1);
  });
});

startServer();
