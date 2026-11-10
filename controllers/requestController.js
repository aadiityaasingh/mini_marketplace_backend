import mongoose from "mongoose";
import PurchaseRequest from "../models/purchaseRequest.js";
import Product from "../models/product.js";
import Notification from "../models/notification.js";
import User from "../models/user.js";

const getUserId = (req) => req.user?._id ?? req.user?.id;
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

// @desc    Send purchase request to seller
// @route   POST /api/requests
// @access  Private
export const createPurchaseRequest = async (req, res) => {
  try {
    const buyerId = getUserId(req);
    const { productId, offerPrice, proposedLocation, message } = req.body;

    if (!isValidId(productId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await Product.findById(productId);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Listing not found.",
      });
    }

    // Prevent seller from buying own item
    if (product.seller.toString() === buyerId.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot purchase your own listing.",
      });
    }

    // Check availability
    if (product.status !== "active") {
      return res.status(400).json({
        success: false,
        message: `This item is not available for purchase (Current status: ${product.status}).`,
      });
    }

    // Prevent duplicate pending or accepted requests from the same buyer
    const existingRequest = await PurchaseRequest.findOne({
      product: productId,
      buyer: buyerId,
      status: { $in: ["pending", "accepted"] },
    });

    if (existingRequest) {
      return res.status(400).json({
        success: false,
        message: "You already have an active request for this listing.",
        requestId: existingRequest._id,
      });
    }

    const numericPrice =
      offerPrice !== undefined && offerPrice !== ""
        ? Math.max(0, Number(offerPrice))
        : product.price;

    const request = await PurchaseRequest.create({
      product: product._id,
      seller: product.seller,
      buyer: buyerId,
      offerPrice: numericPrice,
      proposedLocation: proposedLocation?.trim() || "",
      message: message?.trim() || "",
      status: "pending",
    });

    const populatedRequest = await PurchaseRequest.findById(request._id)
      .populate("buyer", "name avatar department year hostel phone whatsapp")
      .populate("product", "title price category images status listingType location");

    // Create in-app notification for seller
    try {
      const buyerUser = await User.findById(buyerId).select("name");
      const notification = await Notification.create({
        recipient: product.seller,
        sender: buyerId,
        type: "purchase_request",
        title: "New Purchase Request",
        message: `${buyerUser?.name || "A student"} wants to purchase "${product.title}".`,
        link: "/requests?tab=received",
        relatedRequest: request._id,
      });

      emitSocketEvent(
        req,
        `user:${product.seller.toString()}`,
        "notification:new",
        notification
      );

      emitSocketEvent(
        req,
        `user:${product.seller.toString()}`,
        "request:new",
        populatedRequest
      );
    } catch (notifErr) {
      console.error("Purchase request notification error:", notifErr);
    }

    return res.status(201).json({
      success: true,
      message: "Purchase request sent to seller.",
      request: populatedRequest,
    });
  } catch (error) {
    console.error("Create purchase request error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to submit purchase request.",
    });
  }
};

// @desc    Get purchase requests received by seller
// @route   GET /api/requests/received
// @access  Private
export const getReceivedRequests = async (req, res) => {
  try {
    const sellerId = getUserId(req);
    const { status } = req.query;

    const filter = { seller: sellerId };
    if (status && status !== "all") {
      filter.status = status;
    }

    const [requests, pendingCount] = await Promise.all([
      PurchaseRequest.find(filter)
        .populate("buyer", "name avatar department year hostel roomNo phone whatsapp instagram")
        .populate("product", "title price category images status listingType location")
        .sort({ createdAt: -1 })
        .lean(),
      PurchaseRequest.countDocuments({ seller: sellerId, status: "pending" }),
    ]);

    return res.status(200).json({
      success: true,
      count: requests.length,
      pendingCount,
      requests,
    });
  } catch (error) {
    console.error("Get received requests error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load received purchase requests.",
    });
  }
};

// @desc    Get purchase requests sent by buyer
// @route   GET /api/requests/sent
// @access  Private
export const getSentRequests = async (req, res) => {
  try {
    const buyerId = getUserId(req);
    const { status } = req.query;

    const filter = { buyer: buyerId };
    if (status && status !== "all") {
      filter.status = status;
    }

    const requests = await PurchaseRequest.find(filter)
      .populate("seller", "name avatar department year hostel roomNo phone whatsapp instagram")
      .populate("product", "title price category images status listingType location")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: requests.length,
      requests,
    });
  } catch (error) {
    console.error("Get sent requests error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load sent purchase requests.",
    });
  }
};

// @desc    Check buyer's active request status for a specific product
// @route   GET /api/requests/product/:productId/status
// @access  Private
export const checkBuyerRequestStatus = async (req, res) => {
  try {
    const buyerId = getUserId(req);
    const { productId } = req.params;

    if (!isValidId(productId)) {
      return res.status(400).json({ success: false, message: "Invalid product ID." });
    }

    const request = await PurchaseRequest.findOne({
      product: productId,
      buyer: buyerId,
      status: { $in: ["pending", "accepted"] },
    })
      .populate("product", "status")
      .lean();

    return res.status(200).json({
      success: true,
      hasActiveRequest: Boolean(request),
      request: request || null,
    });
  } catch (error) {
    console.error("Check request status error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to check request status.",
    });
  }
};

// @desc    Accept a purchase request
// @route   PATCH /api/requests/:id/accept
// @access  Private (Seller only)
export const acceptRequest = async (req, res) => {
  try {
    const sellerId = getUserId(req);
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid request ID." });
    }

    const request = await PurchaseRequest.findById(id);

    if (!request) {
      return res.status(404).json({ success: false, message: "Purchase request not found." });
    }

    if (request.seller.toString() !== sellerId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to accept this request.",
      });
    }

    if (request.status !== "pending") {
      return res.status(400).json({
        success: false,
        message: `Cannot accept a request with status '${request.status}'.`,
      });
    }

    // Check product availability
    const product = await Product.findById(request.product);

    if (!product || product.status !== "active") {
      return res.status(400).json({
        success: false,
        message: "This product is no longer active or is already reserved/sold.",
      });
    }

    // Atomically reserve the product for this accepted buyer
    product.status = "reserved";
    await product.save();

    request.status = "accepted";
    request.acceptedAt = new Date();
    await request.save();

    const populatedRequest = await PurchaseRequest.findById(request._id)
      .populate("buyer", "name avatar department year hostel phone whatsapp")
      .populate("product", "title price category images status listingType");

    // Notify buyer
    try {
      const sellerUser = await User.findById(sellerId).select("name");
      const notification = await Notification.create({
        recipient: request.buyer,
        sender: sellerId,
        type: "request_accepted",
        title: "Request Accepted!",
        message: `${sellerUser?.name || "The seller"} accepted your request for "${product.title}". Reach out to finalize meetup!`,
        link: "/requests?tab=sent",
        relatedRequest: request._id,
      });

      emitSocketEvent(
        req,
        `user:${request.buyer.toString()}`,
        "notification:new",
        notification
      );

      emitSocketEvent(
        req,
        `user:${request.buyer.toString()}`,
        "request:updated",
        populatedRequest
      );
    } catch (notifErr) {
      console.error("Accept notification error:", notifErr);
    }

    return res.status(200).json({
      success: true,
      message: "Purchase request accepted and product reserved.",
      request: populatedRequest,
      product,
    });
  } catch (error) {
    console.error("Accept request error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to accept purchase request.",
    });
  }
};

// @desc    Reject a purchase request
// @route   PATCH /api/requests/:id/reject
// @access  Private (Seller only)
export const rejectRequest = async (req, res) => {
  try {
    const sellerId = getUserId(req);
    const { id } = req.params;
    const { rejectionReason } = req.body;

    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid request ID." });
    }

    const request = await PurchaseRequest.findById(id);

    if (!request) {
      return res.status(404).json({ success: false, message: "Purchase request not found." });
    }

    if (request.seller.toString() !== sellerId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to decline this request.",
      });
    }

    if (!["pending", "accepted"].includes(request.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot decline a request that is already ${request.status}.`,
      });
    }

    // If it was accepted previously, release the product reservation back to active
    if (request.status === "accepted") {
      const product = await Product.findById(request.product);
      if (product && product.status === "reserved") {
        product.status = "active";
        await product.save();
      }
    }

    request.status = "rejected";
    request.rejectionReason = rejectionReason?.trim() || "";
    request.rejectedAt = new Date();
    await request.save();

    const populatedRequest = await PurchaseRequest.findById(request._id)
      .populate("buyer", "name avatar department year hostel phone whatsapp")
      .populate("product", "title price category images status listingType");

    // Notify buyer
    try {
      const product = await Product.findById(request.product).select("title");
      const notification = await Notification.create({
        recipient: request.buyer,
        sender: sellerId,
        type: "request_rejected",
        title: "Purchase Request Declined",
        message: `Your request for "${product?.title || "item"}" was declined by the seller.`,
        link: "/requests?tab=sent",
        relatedRequest: request._id,
      });

      emitSocketEvent(
        req,
        `user:${request.buyer.toString()}`,
        "notification:new",
        notification
      );

      emitSocketEvent(
        req,
        `user:${request.buyer.toString()}`,
        "request:updated",
        populatedRequest
      );
    } catch (notifErr) {
      console.error("Reject notification error:", notifErr);
    }

    return res.status(200).json({
      success: true,
      message: "Purchase request declined.",
      request: populatedRequest,
    });
  } catch (error) {
    console.error("Reject request error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to decline purchase request.",
    });
  }
};

// @desc    Cancel a purchase request
// @route   PATCH /api/requests/:id/cancel
// @access  Private (Buyer only)
export const cancelRequest = async (req, res) => {
  try {
    const buyerId = getUserId(req);
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid request ID." });
    }

    const request = await PurchaseRequest.findById(id);

    if (!request) {
      return res.status(404).json({ success: false, message: "Purchase request not found." });
    }

    if (request.buyer.toString() !== buyerId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to cancel this request.",
      });
    }

    if (!["pending", "accepted"].includes(request.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot cancel a request that is already ${request.status}.`,
      });
    }

    // If request was accepted and product was reserved, release reservation
    if (request.status === "accepted") {
      const product = await Product.findById(request.product);
      if (product && product.status === "reserved") {
        product.status = "active";
        await product.save();
      }
    }

    request.status = "cancelled";
    request.cancelledAt = new Date();
    await request.save();

    // Notify seller
    try {
      const buyerUser = await User.findById(buyerId).select("name");
      const product = await Product.findById(request.product).select("title");

      const notification = await Notification.create({
        recipient: request.seller,
        sender: buyerId,
        type: "listing_update",
        title: "Request Cancelled",
        message: `${buyerUser?.name || "The buyer"} cancelled their request for "${product?.title || "item"}".`,
        link: "/requests?tab=received",
        relatedRequest: request._id,
      });

      emitSocketEvent(
        req,
        `user:${request.seller.toString()}`,
        "notification:new",
        notification
      );

      emitSocketEvent(
        req,
        `user:${request.seller.toString()}`,
        "request:updated",
        request
      );
    } catch (notifErr) {
      console.error("Cancel notification error:", notifErr);
    }

    return res.status(200).json({
      success: true,
      message: "Purchase request cancelled.",
      request,
    });
  } catch (error) {
    console.error("Cancel request error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to cancel purchase request.",
    });
  }
};

// @desc    Complete transaction and mark product as sold
// @route   PATCH /api/requests/:id/complete
// @access  Private (Seller only)
export const completeRequest = async (req, res) => {
  try {
    const sellerId = getUserId(req);
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: "Invalid request ID." });
    }

    const request = await PurchaseRequest.findById(id);

    if (!request) {
      return res.status(404).json({ success: false, message: "Purchase request not found." });
    }

    if (request.seller.toString() !== sellerId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to complete this request.",
      });
    }

    if (request.status !== "accepted") {
      return res.status(400).json({
        success: false,
        message: "Only accepted requests can be marked as completed.",
      });
    }

    const product = await Product.findById(request.product);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Associated listing was not found.",
      });
    }

    // Mark product as sold (or rented)
    product.status = product.listingType === "rent" ? "rented" : "sold";
    await product.save();

    // Mark current request as completed
    request.status = "completed";
    request.completedAt = new Date();
    await request.save();

    // Automatically decline any other pending requests for this product,
    // ensuring no other user can purchase an unavailable listing.
    const otherPendingRequests = await PurchaseRequest.find({
      product: product._id,
      _id: { $ne: request._id },
      status: "pending",
    });

    if (otherPendingRequests.length > 0) {
      await PurchaseRequest.updateMany(
        {
          product: product._id,
          _id: { $ne: request._id },
          status: "pending",
        },
        {
          status: "rejected",
          rejectionReason: "Item was sold to another campus buyer.",
          rejectedAt: new Date(),
        }
      );

      // Notify other pending buyers
      for (const otherReq of otherPendingRequests) {
        try {
          const autoNotif = await Notification.create({
            recipient: otherReq.buyer,
            sender: sellerId,
            type: "request_rejected",
            title: "Item Sold to Another Student",
            message: `"${product.title}" has been sold to another buyer.`,
            link: "/requests?tab=sent",
          });

          emitSocketEvent(
            req,
            `user:${otherReq.buyer.toString()}`,
            "notification:new",
            autoNotif
          );
        } catch (autoErr) {
          console.error("Auto-reject notification error:", autoErr);
        }
      }
    }

    const populatedRequest = await PurchaseRequest.findById(request._id)
      .populate("buyer", "name avatar department year hostel phone whatsapp")
      .populate("product", "title price category images status listingType");

    // Notify the completing buyer
    try {
      const sellerUser = await User.findById(sellerId).select("name");
      const notification = await Notification.create({
        recipient: request.buyer,
        sender: sellerId,
        type: "request_completed",
        title: "Purchase Completed! 🎉",
        message: `Your purchase of "${product.title}" from ${sellerUser?.name || "seller"} is marked as complete.`,
        link: "/requests?tab=sent",
        relatedRequest: request._id,
      });

      emitSocketEvent(
        req,
        `user:${request.buyer.toString()}`,
        "notification:new",
        notification
      );

      emitSocketEvent(
        req,
        `user:${request.buyer.toString()}`,
        "request:updated",
        populatedRequest
      );
    } catch (notifErr) {
      console.error("Complete notification error:", notifErr);
    }

    return res.status(200).json({
      success: true,
      message: "Transaction completed and product marked as sold.",
      request: populatedRequest,
      product,
    });
  } catch (error) {
    console.error("Complete request error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to complete transaction.",
    });
  }
};
