import mongoose from "mongoose";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const VALID_CATEGORIES = [
  "books",
  "electronics",
  "hostel-essentials",
  "clothing",
  "furniture",
  "sports",
  "cycles",
  "stationery",
  "lab-equipment",
  "other",
];

const VALID_CONDITIONS = ["new", "like-new", "good", "fair"];
const VALID_LISTING_TYPES = ["sale", "rent", "exchange", "donation"];
const VALID_REPORT_REASONS = [
  "inappropriate",
  "counterfeit",
  "spam",
  "wrong_category",
  "overpriced",
  "prohibited",
  "other",
];

// 1. Validate Register Payload
export const validateRegister = (req, res, next) => {
  const { name, email, password } = req.body;
  const errors = [];

  if (!name || typeof name !== "string" || name.trim().length < 2) {
    errors.push({ field: "name", message: "Name must be at least 2 characters long." });
  }

  if (!email || !EMAIL_REGEX.test(email.trim())) {
    errors.push({ field: "email", message: "A valid email address is required." });
  }

  if (!password || typeof password !== "string" || password.length < 6) {
    errors.push({ field: "password", message: "Password must be at least 6 characters long." });
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: errors[0].message,
      errors,
    });
  }

  next();
};

// 2. Validate Login Payload
export const validateLogin = (req, res, next) => {
  const { email, password } = req.body;
  const errors = [];

  if (!email || !EMAIL_REGEX.test(email.trim())) {
    errors.push({ field: "email", message: "A valid email address is required." });
  }

  if (!password || typeof password !== "string") {
    errors.push({ field: "password", message: "Password is required." });
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: errors[0].message,
      errors,
    });
  }

  next();
};

// 3. Validate Change Password Payload
export const validateChangePassword = (req, res, next) => {
  const { currentPassword, newPassword } = req.body;
  const errors = [];

  if (!currentPassword) {
    errors.push({ field: "currentPassword", message: "Current password is required." });
  }

  if (!newPassword || newPassword.length < 6) {
    errors.push({ field: "newPassword", message: "New password must be at least 6 characters long." });
  }

  if (currentPassword && newPassword && currentPassword === newPassword) {
    errors.push({ field: "newPassword", message: "New password must be different from current password." });
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: errors[0].message,
      errors,
    });
  }

  next();
};

// 4. Validate Product Creation / Edit Payload
export const validateProductInput = (req, res, next) => {
  const { title, description, category, condition, listingType, price, location } = req.body;
  const errors = [];

  if (!title || title.trim().length < 3 || title.trim().length > 100) {
    errors.push({ field: "title", message: "Title must be between 3 and 100 characters." });
  }

  if (!description || description.trim().length < 10 || description.trim().length > 2000) {
    errors.push({ field: "description", message: "Description must be between 10 and 2000 characters." });
  }

  if (!category || !VALID_CATEGORIES.includes(category)) {
    errors.push({ field: "category", message: "Please select a valid campus category." });
  }

  if (!condition || !VALID_CONDITIONS.includes(condition)) {
    errors.push({ field: "condition", message: "Please select a valid item condition." });
  }

  if (!listingType || !VALID_LISTING_TYPES.includes(listingType)) {
    errors.push({ field: "listingType", message: "Please select a valid listing type (sale, rent, exchange, donation)." });
  }

  if (listingType === "sale" || listingType === "rent" || price !== undefined) {
    const numPrice = Number(price);
    if (price === undefined || price === "" || Number.isNaN(numPrice) || numPrice < 0) {
      errors.push({ field: "price", message: "A non-negative numeric price is required." });
    }
  }

  if (!location || location.trim().length < 2 || location.trim().length > 100) {
    errors.push({ field: "location", message: "A campus location between 2 and 100 characters is required." });
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: errors[0].message,
      errors,
    });
  }

  next();
};

// 5. Validate Purchase Request Payload
export const validatePurchaseRequestInput = (req, res, next) => {
  const { productId, offerPrice, proposedLocation } = req.body;
  const errors = [];

  if (!productId || !mongoose.isValidObjectId(productId)) {
    errors.push({ field: "productId", message: "A valid product ID is required." });
  }

  if (offerPrice !== undefined && offerPrice !== "") {
    const num = Number(offerPrice);
    if (Number.isNaN(num) || num < 0) {
      errors.push({ field: "offerPrice", message: "Offer price cannot be negative." });
    }
  }

  if (proposedLocation && (proposedLocation.trim().length < 2 || proposedLocation.trim().length > 100)) {
    errors.push({ field: "proposedLocation", message: "Proposed location must be between 2 and 100 characters." });
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: errors[0].message,
      errors,
    });
  }

  next();
};

// 6. Validate Report Payload
export const validateReportInput = (req, res, next) => {
  const { productId, reason, description } = req.body;
  const errors = [];

  if (!productId || !mongoose.isValidObjectId(productId)) {
    errors.push({ field: "productId", message: "A valid product ID is required." });
  }

  if (!reason || !VALID_REPORT_REASONS.includes(reason)) {
    errors.push({ field: "reason", message: "Please specify a valid reason for reporting." });
  }

  if (!description || description.trim().length < 5 || description.trim().length > 1000) {
    errors.push({ field: "description", message: "Report description must be between 5 and 1000 characters." });
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: errors[0].message,
      errors,
    });
  }

  next();
};
