import express from "express";

import {
    createOrder,
    getAllOrders,
    getOrderById,
    getMyOrders,
    getMyOrderById,
    updateOrderStatus,
    cancelMyOrder,
    createPayment,
    getPaymentStatus,
    getStripePaymentStatusBySession,
    createMyReturnRequest,
    createGuestReturnRequest,
    verifyGuestReturnRequest,
    getMyReturnRequests,
    getAllReturnRequests,
    reviewReturnRequest,
    refundReturnRequest,
    recordManualReturnRefund,
    uploadReturnLabel,
    downloadReturnLabel,
    updateReturnRequestStatus,
} from "../controllers/orderController.js";

import {
    protect,
    admin,
    optionalAuth,
} from "../middleware/authMiddleware.js";

import { uploadReturnLabelFile } from "../middleware/returnLabelUpload.js";

const router = express.Router();

// CREATE ORDER - GUEST + CUSTOMER
router.post("/", optionalAuth, createOrder);

// CREATE PAYMENT - GUEST + CUSTOMER
router.post("/:id/payment", optionalAuth, createPayment);

// STRIPE PAYMENT STATUS BY SESSION
router.get("/stripe-session/:sessionId/payment-status", optionalAuth, getStripePaymentStatusBySession);

// PAYMENT STATUS
router.get("/:id/payment-status", optionalAuth, getPaymentStatus);

// =====================================================
// RETURNS
// Static return routes are declared before the admin /:id route.
// =====================================================
router.post("/guest-returns", createGuestReturnRequest);
router.get("/returns/verify/:token", verifyGuestReturnRequest);
router.get("/my-orders/returns", protect, getMyReturnRequests);
router.get("/returns", protect, admin, getAllReturnRequests);
router.patch("/:id/returns/:returnId/review", protect, admin, reviewReturnRequest);
router.post("/:id/returns/:returnId/label", protect, admin, uploadReturnLabelFile.single("returnLabel"), uploadReturnLabel);
router.get("/:id/returns/:returnId/label", protect, downloadReturnLabel);
router.patch("/:id/returns/:returnId/status", protect, admin, updateReturnRequestStatus);
router.post("/:id/returns/:returnId/refund", protect, admin, refundReturnRequest);
router.post("/:id/returns/:returnId/manual-refund", protect, admin, recordManualReturnRefund);
router.post("/:id/returns", protect, createMyReturnRequest);

// MY ORDERS
router.get("/my-orders", protect, getMyOrders);
router.get("/my-orders/:id", protect, getMyOrderById);
router.patch("/my-orders/:id/cancel", protect, cancelMyOrder);

// ALL ORDERS - ADMIN ONLY
router.get("/", protect, admin, getAllOrders);
router.get("/:id", protect, admin, getOrderById);
router.patch("/:id/status", protect, admin, updateOrderStatus);

export default router;
