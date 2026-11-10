import mongoose from "mongoose";
import Report from "../models/report.js";
import Product from "../models/product.js";

const getUserId = (req) => req.user?._id ?? req.user?.id;

// @desc    Submit a report for an inappropriate or fraudulent product
// @route   POST /api/reports
// @access  Private
export const createReport = async (req, res) => {
  try {
    const userId = getUserId(req);
    const { productId, reason, description } = req.body;

    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    if (!reason) {
      return res.status(400).json({
        success: false,
        message: "Report reason is required.",
      });
    }

    const product = await Product.findById(productId);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Listing not found.",
      });
    }

    // Check if user already reported this product
    const existingReport = await Report.findOne({
      product: productId,
      reporter: userId,
      status: "pending",
    });

    if (existingReport) {
      return res.status(400).json({
        success: false,
        message: "You have already submitted a pending report for this product.",
      });
    }

    const report = await Report.create({
      product: productId,
      reporter: userId,
      reason,
      description: description?.trim() || "",
      status: "pending",
    });

    return res.status(201).json({
      success: true,
      message: "Report submitted to campus administrators for review.",
      report,
    });
  } catch (error) {
    console.error("Create report error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to submit report.",
    });
  }
};
