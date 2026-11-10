import mongoose from "mongoose";
import User from "../models/user.js";
import Product from "../models/product.js";
import PurchaseRequest from "../models/purchaseRequest.js";
import Report from "../models/report.js";
import Notification from "../models/notification.js";

const isValidId = (id) => mongoose.isValidObjectId(id);

// Safe helper to dispatch real-time socket events
const emitSocketEvent = (req, room, event, data) => {
  try {
    const io = req.app.get("io");
    if (io) {
      io.to(room).emit(event, data);
    }
  } catch (err) {
    console.error("Socket emit error:", err);
  }
};

// @desc    Get comprehensive platform analytics and marketplace KPIs
// @route   GET /api/admin/stats
// @access  Private (Admin only)
export const getPlatformStats = async (req, res) => {
  try {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      newUsersLast7Days,
      adminCount,
      bannedUsersCount,
      totalListings,
      activeListings,
      soldListings,
      reservedListings,
      removedListings,
      totalRequests,
      pendingRequests,
      completedRequests,
      totalReports,
      pendingReports,
      resolvedReports,
      categoryCounts,
      salesVolumeData,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      User.countDocuments({ role: "admin" }),
      User.countDocuments({ isBanned: true }),
      Product.countDocuments(),
      Product.countDocuments({ status: "active" }),
      Product.countDocuments({ status: "sold" }),
      Product.countDocuments({ status: "reserved" }),
      Product.countDocuments({ status: "removed" }),
      PurchaseRequest.countDocuments(),
      PurchaseRequest.countDocuments({ status: "pending" }),
      PurchaseRequest.countDocuments({ status: "completed" }),
      Report.countDocuments(),
      Report.countDocuments({ status: "pending" }),
      Report.countDocuments({ status: "resolved" }),
      Product.aggregate([
        { $group: { _id: "$category", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Product.aggregate([
        { $match: { status: "sold" } },
        { $group: { _id: null, totalVolume: { $sum: "$price" } } },
      ]),
    ]);

    const totalGrossVolume =
      salesVolumeData.length > 0 ? salesVolumeData[0].totalVolume : 0;

    return res.status(200).json({
      success: true,
      stats: {
        users: {
          total: totalUsers,
          newLast7Days: newUsersLast7Days,
          admins: adminCount,
          banned: bannedUsersCount,
        },
        listings: {
          total: totalListings,
          active: activeListings,
          sold: soldListings,
          reserved: reservedListings,
          removed: removedListings,
        },
        sales: {
          grossVolume: totalGrossVolume,
          completedDeals: completedRequests,
        },
        requests: {
          total: totalRequests,
          pending: pendingRequests,
          completed: completedRequests,
        },
        reports: {
          total: totalReports,
          pending: pendingReports,
          resolved: resolvedReports,
        },
        categoryBreakdown: categoryCounts.map((c) => ({
          category: c._id,
          count: c.count,
        })),
      },
    });
  } catch (error) {
    console.error("Admin stats error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load platform statistics.",
    });
  }
};

// @desc    Get all registered users with search, role filters, and pagination
// @route   GET /api/admin/users
// @access  Private (Admin only)
export const getAllUsers = async (req, res) => {
  try {
    const { search, role, isBanned, page = 1, limit = 20 } = req.query;

    const filter = {};

    if (search?.trim()) {
      filter.$or = [
        { name: { $regex: search.trim(), $options: "i" } },
        { email: { $regex: search.trim(), $options: "i" } },
        { department: { $regex: search.trim(), $options: "i" } },
      ];
    }

    if (role && role !== "all") {
      filter.role = role;
    }

    if (isBanned !== undefined && isBanned !== "all") {
      filter.isBanned = isBanned === "true";
    }

    const skip = (Math.max(1, Number(page)) - 1) * Number(limit);

    const [users, total] = await Promise.all([
      User.find(filter)
        .select("-password")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      User.countDocuments(filter),
    ]);

    // Attach listings count for each user
    const usersWithCounts = await Promise.all(
      users.map(async (u) => {
        const listingsCount = await Product.countDocuments({ seller: u._id });
        return {
          ...u,
          id: u._id,
          listingsCount,
        };
      })
    );

    return res.status(200).json({
      success: true,
      users: usersWithCounts,
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
        limit: Number(limit),
      },
    });
  } catch (error) {
    console.error("Admin get users error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load users list.",
    });
  }
};

// @desc    Change user role (e.g. promote to admin or demote to user)
// @route   PATCH /api/admin/users/:id/role
// @access  Private (Admin only)
export const updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    const adminId = req.user.id;

    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }

    if (!["user", "admin"].includes(role)) {
      return res.status(400).json({ success: false, message: "Role must be 'user' or 'admin'." });
    }

    // Prevent self-demotion
    if (id.toString() === adminId.toString() && role !== "admin") {
      return res.status(400).json({
        success: false,
        message: "You cannot remove your own admin privileges.",
      });
    }

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    user.role = role;
    await user.save();

    return res.status(200).json({
      success: true,
      message: `User role updated to '${role}'.`,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Update user role error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update user role.",
    });
  }
};

// @desc    Ban or unban user
// @route   PATCH /api/admin/users/:id/ban
// @access  Private (Admin only)
export const toggleBanUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { banReason } = req.body;
    const adminId = req.user.id;

    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }

    if (id.toString() === adminId.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot suspend your own admin account.",
      });
    }

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    const newBannedState = !user.isBanned;
    user.isBanned = newBannedState;
    user.banReason = newBannedState ? (banReason?.trim() || "Violation of campus guidelines") : "";
    await user.save();

    // If user is banned, hide all their active listings
    if (newBannedState) {
      await Product.updateMany(
        { seller: user._id, status: "active" },
        { status: "removed" }
      );
    }

    return res.status(200).json({
      success: true,
      message: newBannedState
        ? `User ${user.name} has been suspended.`
        : `User ${user.name} has been unbanned.`,
      isBanned: user.isBanned,
    });
  } catch (error) {
    console.error("Toggle ban error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update user suspension state.",
    });
  }
};

// @desc    Permanently delete user and their listings
// @route   DELETE /api/admin/users/:id
// @access  Private (Admin only)
export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const adminId = req.user.id;

    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }

    if (id.toString() === adminId.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot delete your own admin account.",
      });
    }

    const user = await User.findByIdAndDelete(id);

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    // Clean up user's products
    await Product.deleteMany({ seller: id });

    return res.status(200).json({
      success: true,
      message: `User ${user.name} and their listings have been deleted.`,
    });
  } catch (error) {
    console.error("Delete user error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete user.",
    });
  }
};

// @desc    Get all product listings with administrative filters
// @route   GET /api/admin/listings
// @access  Private (Admin only)
export const getAllListings = async (req, res) => {
  try {
    const { search, category, status, page = 1, limit = 20 } = req.query;

    const filter = {};

    if (search?.trim()) {
      filter.$or = [
        { title: { $regex: search.trim(), $options: "i" } },
        { description: { $regex: search.trim(), $options: "i" } },
      ];
    }

    if (category && category !== "all") {
      filter.category = category;
    }

    if (status && status !== "all") {
      filter.status = status;
    }

    const skip = (Math.max(1, Number(page)) - 1) * Number(limit);

    const [products, total] = await Promise.all([
      Product.find(filter)
        .populate("seller", "name email avatar department")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      Product.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      products,
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
        limit: Number(limit),
      },
    });
  } catch (error) {
    console.error("Admin get listings error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load listings.",
    });
  }
};

// @desc    Admin remove an inappropriate listing
// @route   PATCH /api/admin/listings/:id/remove
// @access  Private (Admin only)
export const adminRemoveListing = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid product ID." });
    }

    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({ success: false, message: "Listing not found." });
    }

    product.status = "removed";
    await product.save();

    // Notify seller
    try {
      const notification = await Notification.create({
        recipient: product.seller,
        type: "listing_update",
        title: "Listing Removed by Admin",
        message: `Your listing "${product.title}" was removed. Reason: ${reason || "Violation of campus guidelines"}.`,
        link: "/my-listings",
      });

      emitSocketEvent(
        req,
        `user:${product.seller.toString()}`,
        "notification:new",
        notification
      );
    } catch (notifErr) {
      console.error("Remove listing notification error:", notifErr);
    }

    return res.status(200).json({
      success: true,
      message: `Listing "${product.title}" has been removed.`,
      product,
    });
  } catch (error) {
    console.error("Admin remove listing error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to remove listing.",
    });
  }
};

// @desc    Admin restore a removed listing
// @route   PATCH /api/admin/listings/:id/restore
// @access  Private (Admin only)
export const adminRestoreListing = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid product ID." });
    }

    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({ success: false, message: "Listing not found." });
    }

    product.status = "active";
    await product.save();

    return res.status(200).json({
      success: true,
      message: `Listing "${product.title}" has been restored to active status.`,
      product,
    });
  } catch (error) {
    console.error("Admin restore listing error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to restore listing.",
    });
  }
};

// @desc    Get all product reports
// @route   GET /api/admin/reports
// @access  Private (Admin only)
export const getAllReports = async (req, res) => {
  try {
    const { status } = req.query;

    const filter = {};
    if (status && status !== "all") {
      filter.status = status;
    }

    const reports = await Report.find(filter)
      .populate("reporter", "name email avatar department")
      .populate({
        path: "product",
        populate: { path: "seller", select: "name email avatar" },
      })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: reports.length,
      reports,
    });
  } catch (error) {
    console.error("Get reports error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load reports.",
    });
  }
};

// @desc    Resolve or dismiss a report
// @route   PATCH /api/admin/reports/:id/resolve
// @access  Private (Admin only)
export const resolveReport = async (req, res) => {
  try {
    const { id } = req.params;
    const { action, resolutionNotes } = req.body;
    const adminId = req.user.id;

    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid report ID." });
    }

    if (!["remove_product", "dismiss"].includes(action)) {
      return res.status(400).json({
        success: false,
        message: "Action must be 'remove_product' or 'dismiss'.",
      });
    }

    const report = await Report.findById(id);

    if (!report) {
      return res.status(404).json({ success: false, message: "Report not found." });
    }

    if (action === "remove_product") {
      const product = await Product.findById(report.product);
      if (product) {
        product.status = "removed";
        await product.save();

        // Notify seller
        try {
          const notification = await Notification.create({
            recipient: product.seller,
            type: "listing_update",
            title: "Listing Removed After Campus Report",
            message: `Your listing "${product.title}" was removed following review. Reason: ${resolutionNotes || "Violates campus safety policies."}`,
            link: "/my-listings",
          });

          emitSocketEvent(
            req,
            `user:${product.seller.toString()}`,
            "notification:new",
            notification
          );
        } catch (notifErr) {
          console.error("Report resolution notification error:", notifErr);
        }
      }

      report.status = "resolved";
    } else {
      report.status = "dismissed";
    }

    report.resolutionNotes = resolutionNotes?.trim() || "";
    report.resolvedBy = adminId;
    report.resolvedAt = new Date();
    await report.save();

    return res.status(200).json({
      success: true,
      message: action === "remove_product"
        ? "Report resolved and product removed."
        : "Report dismissed.",
      report,
    });
  } catch (error) {
    console.error("Resolve report error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to process report.",
    });
  }
};

// @desc    Toggle featured status for a listing
// @route   PATCH /api/admin/listings/:id/feature
// @access  Private (Admin only)
export const toggleFeaturedListing = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid product ID." });
    }

    const product = await Product.findById(id);
    if (!product) {
      return res.status(404).json({ success: false, message: "Listing not found." });
    }

    product.isFeatured = !product.isFeatured;
    await product.save();

    return res.status(200).json({
      success: true,
      message: product.isFeatured
        ? `Listing "${product.title}" is now featured on the homepage!`
        : `Listing "${product.title}" is no longer featured.`,
      isFeatured: product.isFeatured,
      product,
    });
  } catch (error) {
    console.error("Toggle featured listing error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to toggle featured status.",
    });
  }
    return res.status(500).json({
      success: false,
      message: "Failed to process report.",
    });
  }
