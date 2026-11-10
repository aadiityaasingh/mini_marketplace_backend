import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"],
      maxlength: [50, "Name cannot exceed 50 characters"],
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        "Please provide a valid email address",
      ],
    },

    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [8, "Password must be at least 8 characters"],
      select: false,
    },

    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
      index: true,
    },

    isBanned: {
      type: Boolean,
      default: false,
      index: true,
    },

    banReason: {
      type: String,
      default: "",
      trim: true,
      maxlength: [200, "Ban reason cannot exceed 200 characters"],
    },

    bannedAt: {
      type: Date,
      default: null,
    },

    studentId: {
      type: String,
      trim: true,
      default: "",
      maxlength: [30, "Student ID cannot exceed 30 characters"],
    },

    department: {
      type: String,
      trim: true,
      default: "",
      maxlength: [50, "Department cannot exceed 50 characters"],
    },

    year: {
      type: Number,
      min: [1, "Year must be at least 1"],
      max: [5, "Year cannot exceed 5"],
      default: null,
    },

    hostel: {
      type: String,
      trim: true,
      default: "",
      maxlength: [50, "Hostel cannot exceed 50 characters"],
    },

    roomNumber: {
      type: String,
      trim: true,
      default: "",
      maxlength: [20, "Room number cannot exceed 20 characters"],
    },

    bio: {
      type: String,
      trim: true,
      default: "",
      maxlength: [300, "Bio cannot exceed 300 characters"],
    },

    avatar: {
      type: String,
      default: "",
    },

    phone: {
      type: String,
      trim: true,
      default: "",
      maxlength: [15, "Phone number cannot exceed 15 characters"],
    },

    whatsapp: {
      type: String,
      trim: true,
      default: "",
      maxlength: [15, "WhatsApp number cannot exceed 15 characters"],
    },

    telegram: {
      type: String,
      trim: true,
      default: "",
      maxlength: [50, "Telegram handle cannot exceed 50 characters"],
    },

    instagram: {
      type: String,
      trim: true,
      default: "",
      maxlength: [50, "Instagram handle cannot exceed 50 characters"],
    },

    preferredContactMethod: {
      type: String,
      enum: ["chat", "phone", "whatsapp"],
      default: "chat",
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ createdAt: -1 });

const User = mongoose.model("User", userSchema);

export default User;
