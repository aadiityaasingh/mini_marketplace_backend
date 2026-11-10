import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import {
  createProduct,
  getAllProducts,
  getProductById,
  updateProduct,
  deleteProduct,
  updateProductStatus,
  getMyProducts,
  getCategories,
  getFeaturedProducts,
  getRecentProducts,
  getRelatedProducts,
} from "../controllers/productController.js";
import { uploadProductImages } from "../middleware/uploadMiddleware.js";
import { validateProductInput } from "../middleware/validationMiddleware.js";

const router = express.Router();

// Public catalogue discovery
router.get("/", getAllProducts);
router.get("/categories", getCategories);
router.get("/featured", getFeaturedProducts);
router.get("/recent", getRecentProducts);
router.get("/:id/related", getRelatedProducts);
router.get("/:id", getProductById);

// Seller personal listings
router.get("/my-products", protect, getMyProducts);

// Create a product with images & payload validation
router.post(
  "/",
  protect,
  uploadProductImages,
  validateProductInput,
  createProduct
);

// Update listing status
router.patch("/:id/status", protect, updateProductStatus);

// Edit a listing, including adding new images & payload validation
router.patch(
  "/:id",
  protect,
  uploadProductImages,
  validateProductInput,
  updateProduct
);

// Delete a listing
router.delete("/:id", protect, deleteProduct);

export default router;
