
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import User from "../models/user.js";
import Product from "../models/product.js";
import Wishlist from "../models/wishlist.js";

// Helper to format safe user output
const formatSafeUser = (user) => ({
  id: user._id,
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  avatar: user.avatar || "",
  bio: user.bio || "",
  department: user.department || "",
  year: user.year || "",
  hostel: user.hostel || "",
  roomNo: user.roomNo || "",
  phone: user.phone || "",
  whatsapp: user.whatsapp || "",
  instagram: user.instagram || "",
  preferredContactMethod: user.preferredContactMethod || "chat",
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

// @desc    Get current user profile with dashboard stats
// @route   GET /api/users/me
// @access  Private
export const getMyProfile = async (req, res) => {
  try {
    const userId = req.user.id;

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    // Calculate user marketplace stats
    const [totalListings, activeListings, soldListings, wishlistCount] =
      await Promise.all([
        Product.countDocuments({ seller: userId }),
        Product.countDocuments({ seller: userId, status: "active" }),
        Product.countDocuments({ seller: userId, status: "sold" }),
        Wishlist.countDocuments({ user: userId }),
      ]);

    return res.status(200).json({
      success: true,
      user: formatSafeUser(user),
      stats: {
        totalListings,
        activeListings,
        soldListings,
        wishlistCount,
      },
    });
  } catch (error) {
    console.error("Profile fetch error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }
};

// @desc    Update personal and contact details
// @route   PATCH /api/users/me
// @access  Private
export const updateProfile = async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      name,
      bio,
      department,
      year,
      hostel,
      roomNo,
      phone,
      whatsapp,
      instagram,
      preferredContactMethod,
    } = req.body;

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    // Validation
    if (name !== undefined) {
      const trimmedName = name.trim();
      if (trimmedName.length < 2 || trimmedName.length > 50) {
        return res.status(400).json({
          success: false,
          message: "Name must be between 2 and 50 characters.",
        });
      }
      user.name = trimmedName;
    }

    if (bio !== undefined) {
      user.bio = bio.trim().slice(0, 300);
    }

    if (department !== undefined) {
      user.department = department.trim().slice(0, 100);
    }

    if (year !== undefined) {
      user.year = year.trim().slice(0, 50);
    }

    if (hostel !== undefined) {
      user.hostel = hostel.trim().slice(0, 100);
    }

    if (roomNo !== undefined) {
      user.roomNo = roomNo.trim().slice(0, 30);
    }

    if (phone !== undefined) {
      user.phone = phone.trim().slice(0, 20);
    }

    if (whatsapp !== undefined) {
      user.whatsapp = whatsapp.trim().slice(0, 20);
    }

    if (instagram !== undefined) {
      user.instagram = instagram.trim().replace(/^@/, "").slice(0, 50);
    }

    if (preferredContactMethod !== undefined) {
      if (!["chat", "phone", "whatsapp"].includes(preferredContactMethod)) {
        return res.status(400).json({
          success: false,
          message: "Preferred contact method must be 'chat', 'phone', or 'whatsapp'.",
        });
      }
      user.preferredContactMethod = preferredContactMethod;
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      user: formatSafeUser(user),
    });
  } catch (error) {
    console.error("Update profile error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Failed to update profile.",
    });
  }
};

// @desc    Upload or update avatar
// @route   PATCH /api/users/me/avatar
// @access  Private
export const updateAvatar = async (req, res) => {
  try {
    const userId = req.user.id;

    if (!req.file || !req.file.path) {
      return res.status(400).json({
        success: false,
        message: "Please choose an image to upload.",
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    user.avatar = req.file.path;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Profile picture updated successfully.",
      avatar: user.avatar,
      user: formatSafeUser(user),
    });
  } catch (error) {
    console.error("Avatar upload error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to upload profile picture.",
    });
  }
};

// @desc    Remove avatar
// @route   DELETE /api/users/me/avatar
// @access  Private
export const removeAvatar = async (req, res) => {
  try {
    const userId = req.user.id;

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    user.avatar = "";
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Profile picture removed successfully.",
      avatar: "",
      user: formatSafeUser(user),
    });
  } catch (error) {
    console.error("Remove avatar error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to remove profile picture.",
    });
  }
};

// @desc    Change password
// @route   PATCH /api/users/me/password
// @access  Private
export const changePassword = async (req, res) => {
  try {
    const userId = req.user.id;
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Current password and new password are required.",
      });
    }

    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "New password and confirmation do not match.",
      });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 8 characters long.",
      });
    }

    const user = await User.findById(userId).select("+password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Current password is incorrect.",
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password cannot be the same as your current password.",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);
    user.password = hashedPassword;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password changed successfully.",
    });
  } catch (error) {
    console.error("Change password error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to change password.",
    });
  }
};

// @desc    Get public profile for any user/seller
// @route   GET /api/users/:id
// @access  Public
export const getPublicProfile = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const user = await User.findById(id).select(
      "name avatar bio department year hostel roomNo phone whatsapp instagram preferredContactMethod createdAt"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const [activeProducts, soldCount] = await Promise.all([
      Product.find({ seller: user._id, status: "active" })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      Product.countDocuments({ seller: user._id, status: "sold" }),
    ]);

    return res.status(200).json({
      success: true,
      user: {
        id: user._id,
        _id: user._id,
        name: user.name,
        avatar: user.avatar || "",
        bio: user.bio || "",
        department: user.department || "",
        year: user.year || "",
        hostel: user.hostel || "",
        roomNo: user.roomNo || "",
        phone: user.phone || "",
        whatsapp: user.whatsapp || "",
        instagram: user.instagram || "",
        preferredContactMethod: user.preferredContactMethod || "chat",
        createdAt: user.createdAt,
      },
      stats: {
        activeCount: activeProducts.length,
        soldCount,
      },
      products: activeProducts,
    });
  } catch (error) {
    console.error("Public profile fetch error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load public profile.",
    });
  }
};
