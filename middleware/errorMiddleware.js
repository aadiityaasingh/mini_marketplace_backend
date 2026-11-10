import { AppError } from "../utils/appError.js";

// Handle 404 Not Found for any unmatched route
export const notFoundHandler = (req, res, next) => {
  next(new AppError(`Cannot find endpoint ${req.method} ${req.originalUrl} on this server.`, 404));
};

// Global centralized error handling middleware
export const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message || "Internal server error.";
  error.statusCode = err.statusCode || 500;

  // 1. Mongoose Invalid ObjectId (CastError)
  if (err.name === "CastError") {
    const message = `Invalid format for resource identifier '${err.value}'.`;
    error = new AppError(message, 400);
  }

  // 2. Mongoose Duplicate Key Error (Code 11000)
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || "field";
    const value = err.keyValue ? err.keyValue[field] : "";
    const message = `An account or record with this ${field} ('${value}') already exists.`;
    error = new AppError(message, 409);
  }

  // 3. Mongoose Validation Error
  if (err.name === "ValidationError") {
    const validationErrors = Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    const message = "Request validation failed. Please review the provided fields.";
    error = new AppError(message, 400, validationErrors);
  }

  // 4. JWT Verification Errors
  if (err.name === "JsonWebTokenError") {
    error = new AppError("Invalid authentication token. Please log in again.", 401);
  }

  if (err.name === "TokenExpiredError") {
    error = new AppError("Authentication session expired. Please log in again.", 401);
  }

  // 5. Multer File Upload Errors
  if (err.name === "MulterError") {
    let message = "File upload failed.";
    if (err.code === "LIMIT_FILE_SIZE") {
      message = "Uploaded file exceeds maximum allowed file size limit.";
    } else if (err.code === "LIMIT_FILE_COUNT") {
      message = "Too many files uploaded at once.";
    } else if (err.code === "LIMIT_UNEXPECTED_FILE") {
      message = `Unexpected upload field '${err.field}'.`;
    }
    error = new AppError(message, 400);
  }

  // Log server errors for monitoring (500s or unhandled operational issues)
  if (error.statusCode >= 500) {
    console.error(`[SERVER ERROR] ${req.method} ${req.originalUrl}:`, err);
  }

  const isProduction = process.env.NODE_ENV === "production";

  return res.status(error.statusCode).json({
    success: false,
    message: error.message,
    ...(error.errors && { errors: error.errors }),
    ...(!isProduction && { stack: err.stack }),
  });
};
