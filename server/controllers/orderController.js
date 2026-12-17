import { calculateInclusivePricing } from "../utils/pricing.js";
import Order from "../models/Order.js";
import { enqueuePaidOrderForFortnox } from "../services/fortnoxService.js";
import { enqueueRefundEventForFortnox } from "../services/fortnoxService.js";
import Product from "../models/Product.js";
import mongoose from "mongoose";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

import {
    sendOrderConfirmationEmail,
    sendOrderProcessingEmail,
    sendOrderShippedEmail,
    sendOrderDeliveredEmail,
    sendOrderCancelledEmail,
    sendReturnVerificationEmail,
} from "../utils/mailer.js";

import {
    createStripeCheckoutSession,
    constructStripeWebhookEvent,
    getStripeCheckoutSession,
    createSwishPayment,
    getSwishPayment,
    createStripeRefund,
} from "../services/paymentService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PRIVATE_RETURN_LABELS_DIR = path.resolve(__dirname, "../private-return-labels");

// =========================
// EMAIL VALIDATION
// =========================

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// =========================
// PAYMENT METHODS
// =========================

const allowedPaymentMethods = ["cod", "stripe", "klarna", "swish"];

// =========================
// ORDER STATUS FLOW
// =========================

const allowedStatuses = [
    "pending",
    "processing",
    "shipped",
    "delivered",
    "cancelled",
];

// =========================
// VALID STATUS TRANSITIONS
// =========================

const allowedTransitions = {
    pending: ["processing", "cancelled"],

    processing: ["shipped", "cancelled"],

    shipped: ["delivered"],

    delivered: [],

    cancelled: [],
};

// =========================
// ORDER STATUS EMAIL MAP
// =========================

const statusEmailMap = {
    processing: sendOrderProcessingEmail,

    shipped: sendOrderShippedEmail,

    delivered: sendOrderDeliveredEmail,

    cancelled: sendOrderCancelledEmail,
};

// =====================================================
// GENERATE ORDER NUMBER
// =====================================================

const generateOrderNumber = async (session) => {
    const lastOrder = await Order.findOne()
        .sort({
            createdAt: -1,
        })
        .session(session);

    let nextNumber = 1;

    if (lastOrder?.orderNumber) {
        const currentNumber = parseInt(
            lastOrder.orderNumber.replace("HARRAGA-", ""),
            10,
        );

        if (!isNaN(currentNumber)) {
            nextNumber = currentNumber + 1;
        }
    }

    return `HARRAGA-${String(nextNumber).padStart(6, "0")}`;
};

// =====================================================
// DECREASE STOCK
// =====================================================

const decreaseStock = async (order, session) => {
    if (!Array.isArray(order.items)) {
        throw new Error("Order items are missing");
    }

    for (const item of order.items) {
        const updatedProduct = await Product.findOneAndUpdate(
            {
                _id: item.productId,

                isActive: true,

                stock: {
                    $gte: item.quantity,
                },
            },

            {
                $inc: {
                    stock: -item.quantity,
                },
            },

            {
                new: true,

                session,
            },
        );

        if (!updatedProduct) {
            throw new Error(`Not enough stock for ${item.name}`);
        }
    }
};

// =====================================================
// RESTORE STOCK
// =====================================================

const restoreStock = async (order) => {
    if (!Array.isArray(order?.items) || order.items.length === 0) {
        throw new Error("Order contains no items");
    }

    // Idempotency: never restore the same order's stock twice.
    if (order.stockRestored === true) {
        return false;
    }

    // COD stock is deducted when the order is created.
    // Online stock is deducted only after provider-confirmed payment.
    // Never add stock back for an unpaid online order.
    const stockWasDeducted =
        order.stockDeducted === true ||
        order.payment?.status === "paid" ||
        order.payment?.method === "cod";

    if (!stockWasDeducted) {
        return false;
    }

    for (const item of order.items) {
        if (!item.productId || !mongoose.Types.ObjectId.isValid(item.productId)) {
            throw new Error("Order contains an invalid product");
        }

        const quantity = Number(item.quantity);
        if (!Number.isInteger(quantity) || quantity < 1) {
            throw new Error("Order contains an invalid quantity");
        }

        const product = await Product.findById(item.productId);
        if (!product) {
            throw new Error(
                `Product not found while restoring stock: ${item.name || item.productId}`,
            );
        }

        product.stock = Number(product.stock) + quantity;
        await product.save();
    }

    // Order schema already uses stockRestored; persist the idempotency marker.
    order.stockRestored = true;
    await order.save();

    return true;
};

// =====================================================
// SEND STATUS EMAIL
// =====================================================

const sendStatusEmail = async (order, status) => {
    if (!order?.customer?.email) {
        console.log(`ℹ️ No customer email. ${status} notification skipped.`);

        return false;
    }

    const emailFunction = statusEmailMap[status];

    if (!emailFunction) {
        return false;
    }

    const alreadySent =
        Array.isArray(order.statusEmailNotifications) &&
        order.statusEmailNotifications.some(
            (notification) => notification.status === status,
        );

    if (alreadySent) {
        console.log(`ℹ️ ${status} email already sent for ${order.orderNumber}.`);

        return false;
    }

    try {
        await emailFunction(order.customer.email, order);

        if (!Array.isArray(order.statusEmailNotifications)) {
            order.statusEmailNotifications = [];
        }

        order.statusEmailNotifications.push({
            status,

            type: "status",

            sentAt: new Date(),
        });

        await order.save();

        console.log(`✅ ${status} notification email sent:`, order.orderNumber);

        return true;
    } catch (emailError) {
        console.error(
            `❌ ${status} email failed:`,
            emailError?.message || emailError,
        );

        return false;
    }
};

// =====================================================
// FINALIZE PAID ORDER
// =====================================================

export const finalizePaidOrder = async (orderId, providerData = {}) => {
    const session = await mongoose.startSession();

    try {
        session.startTransaction();

        const order = await Order.findById(orderId).session(session);

        if (!order) {
            throw new Error("Order not found");
        }

        // =========================
        // IDEMPOTENCY
        // =========================

        if (order.payment?.status === "paid") {
            // Fortnox: ensure a paid order has one durable export snapshot.
            await enqueuePaidOrderForFortnox(order, session);

            await session.commitTransaction();

            return order;
        }

        // =========================
        // CANCELLED ORDER
        // =========================

        if (order.status === "cancelled") {
            throw new Error("Cancelled order cannot be paid");
        }

        // =========================
        // DECREASE STOCK ONLY NOW
        // =========================

        await decreaseStock(order, session);

        // Record that stock has now been deducted for this paid online order.
        order.stockDeducted = true;

        // =========================
        // PAYMENT
        // =========================

        order.payment.status = "paid";

        order.payment.paidAt = new Date();

        order.payment.lastUpdatedAt = new Date();

        if (providerData.provider) {
            order.payment.provider = providerData.provider;
        }

        if (providerData.providerStatus) {
            order.payment.providerStatus = providerData.providerStatus;
        }

        if (providerData.stripePaymentIntentId) {
            order.payment.stripePaymentIntentId = providerData.stripePaymentIntentId;
        }

        if (providerData.stripeSessionId) {
            order.payment.stripeSessionId = providerData.stripeSessionId;
        }

        if (providerData.swishPaymentId) {
            order.payment.swishPaymentId = providerData.swishPaymentId;
        }

        // =========================
        // ORDER STATUS
        // =========================

        order.status = "processing";

        if (!Array.isArray(order.statusHistory)) {
            order.statusHistory = [];
        }

        order.statusHistory.push({
            status: "processing",

            changedAt: new Date(),

            changedBy: null,
        });

        await order.save({
            session,
        });

        // Fortnox: save the sales snapshot in the same transaction as payment confirmation.
        await enqueuePaidOrderForFortnox(order, session);

        await session.commitTransaction();

        // =========================
        // SEND EMAILS AFTER COMMIT
        // =========================

        if (order.customer?.email) {
            try {
                await sendOrderConfirmationEmail(order.customer.email, order);
            } catch (error) {
                console.error("Confirmation email failed:", error?.message || error);
            }
        }

        await sendStatusEmail(order, "processing");

        return order;
    } catch (error) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }

        throw error;
    } finally {
        await session.endSession();
    }
};

// =====================================================
// CREATE ORDER
// =====================================================

export const createOrder = async (req, res) => {
    const session = await mongoose.startSession();

    try {
        const { items, customer } = req.body;

        // Support both payload formats used by checkout clients.
        const paymentMethod =
            req.body?.payment?.method || req.body?.paymentMethod || "cod";

        // =========================
        // VALIDATE CART
        // =========================

        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({
                success: false,

                message: "Cart is empty",
            });
        }

        if (items.length > 50) {
            return res.status(400).json({
                success: false,

                message: "Too many different products in one order",
            });
        }

        // =========================
        // PAYMENT METHOD
        // =========================

        const selectedPaymentMethod = String(paymentMethod || "cod")
            .trim()
            .toLowerCase();

        if (!allowedPaymentMethods.includes(selectedPaymentMethod)) {
            return res.status(400).json({
                success: false,

                message: "Invalid payment method",
            });
        }

        // =========================
        // CUSTOMER
        // =========================

        if (!customer?.name || !customer?.address || !customer?.phone) {
            return res.status(400).json({
                success: false,

                message: "Missing customer info",
            });
        }

        // =========================
        // VALIDATE ITEMS
        // =========================

        for (const item of items) {
            if (
                !item.productId ||
                !mongoose.Types.ObjectId.isValid(item.productId) ||
                !item.quantity ||
                !Number.isInteger(Number(item.quantity)) ||
                Number(item.quantity) < 1
            ) {
                return res.status(400).json({
                    success: false,

                    message: "Invalid order item",
                });
            }

            if (Number(item.quantity) > 100) {
                return res.status(400).json({
                    success: false,

                    message: "Maximum quantity per product is 100",
                });
            }
        }

        // =========================
        // DUPLICATES
        // =========================

        const productIds = items.map((item) => String(item.productId));

        const uniqueProductIds = new Set(productIds);

        if (uniqueProductIds.size !== productIds.length) {
            return res.status(400).json({
                success: false,

                message: "Duplicate products are not allowed in the order",
            });
        }

        // =========================
        // SAFE CUSTOMER
        // =========================

        const safeCustomer = {
            name: String(customer.name).trim(),

            email: String(customer.email || "")
                .trim()
                .toLowerCase(),

            address: String(customer.address).trim(),

            phone: String(customer.phone).trim(),

            city: String(customer.city || "").trim(),

            postalCode: String(customer.postalCode || "").trim(),
        };

        if (!safeCustomer.name || !safeCustomer.address || !safeCustomer.phone) {
            return res.status(400).json({
                success: false,

                message: "Missing customer info",
            });
        }

        if (safeCustomer.email && !emailRegex.test(safeCustomer.email)) {
            return res.status(400).json({
                success: false,

                message: "Invalid email format",
            });
        }

        // =========================
        // START TRANSACTION
        // =========================

        session.startTransaction();

        // =========================
        // PRODUCTS
        // =========================

        const safeItems = [];

        for (const item of items) {
            const product = await Product.findById(item.productId).session(session);

            if (!product) {
                await session.abortTransaction();

                return res.status(404).json({
                    success: false,

                    message: `Product not found: ${item.name || item.productId}`,
                });
            }

            if (!product.isActive) {
                await session.abortTransaction();

                return res.status(400).json({
                    success: false,

                    message: `${product.name} is unavailable`,
                });
            }

            if (product.stock < Number(item.quantity)) {
                await session.abortTransaction();

                return res.status(400).json({
                    success: false,

                    message: `Not enough stock for ${product.name}. Available: ${product.stock}`,
                });
            }

            safeItems.push({
                productId: product._id,

                name: product.name,

                image: product.images?.[0] || product.image || "",

                price: Number(product.price),

                quantity: Number(item.quantity),
            });
        }

        // =========================
        // PRICING
        // =========================

        const subtotal =
            Math.round(
                safeItems.reduce(
                    (total, item) => total + Number(item.price) * Number(item.quantity),
                    0,
                ) * 100,
            ) / 100;

        // Catalog prices and shipping are VAT-inclusive (25%).
        // Extract the VAT portion for accounting; do not add it again.
        const shipping = safeItems.length > 0 ? 49 : 0;
        const safePricing = calculateInclusivePricing({ subtotal, shipping });

        // =========================
        // ORDER NUMBER
        // =========================

        const orderNumber = await generateOrderNumber(session);

        // =========================
        // PAYMENT
        // =========================

        const paymentProvider =
            selectedPaymentMethod === "klarna" ? "stripe" : selectedPaymentMethod;

        const safePayment = {
            method: selectedPaymentMethod,

            status: "pending",

            provider: paymentProvider,

            providerStatus: "pending",

            stripeSessionId: null,

            stripePaymentIntentId: null,

            swishPaymentId: null,

            paidAt: null,

            lastUpdatedAt: new Date(),
        };

        // =========================
        // INITIAL STATUS HISTORY
        // =========================

        const initialStatusHistory = [
            {
                status: "pending",

                changedAt: new Date(),

                changedBy: req.user?._id || null,
            },
        ];

        // =========================
        // CREATE ORDER
        // =========================

        const order = new Order({
            orderNumber,

            user: req.user?._id || null,

            items: safeItems,

            customer: safeCustomer,

            pricing: safePricing,

            payment: safePayment,

            status: "pending",

            statusHistory: initialStatusHistory,

            statusEmailNotifications: [],
        });

        const savedOrder = await order.save({
            session,
        });

        // =========================
        // COD
        // =========================

        if (selectedPaymentMethod === "cod") {
            await decreaseStock(savedOrder, session);
        }

        // =========================
        // COMMIT
        // =========================

        await session.commitTransaction();

        // =========================
        // COD EMAIL
        // =========================

        if (selectedPaymentMethod === "cod" && safeCustomer.email) {
            try {
                await sendOrderConfirmationEmail(safeCustomer.email, savedOrder);

                savedOrder.statusEmailNotifications.push({
                    status: "pending",

                    type: "confirmation",

                    sentAt: new Date(),
                });

                await savedOrder.save();
            } catch (emailError) {
                console.error(
                    "Confirmation email failed:",
                    emailError?.message || emailError,
                );
            }
        }

        // =========================
        // SUCCESS
        // =========================

        return res.status(201).json({
            success: true,

            message: "Order created successfully",

            order: savedOrder,

            paymentRequired: selectedPaymentMethod !== "cod",
        });
    } catch (error) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }

        console.error("CREATE ORDER ERROR:", error);

        if (error?.code === 11000) {
            return res.status(409).json({
                success: false,

                message: "Order number conflict. Please try again.",
            });
        }

        return res.status(500).json({
            success: false,

            message: "Server error while creating order",
        });
    } finally {
        await session.endSession();
    }
};

// =====================================================
// CREATE PAYMENT
// =====================================================

export const createPayment = async (req, res) => {
    try {
        const { id } = req.params;
        const { paymentMethod } = req.body;

        console.log("CREATE PAYMENT:", {
            orderId: id,
            paymentMethod,
            userId: req.user?.id || null,
        });

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID.",
            });
        }

        const order = await Order.findById(id);

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found.",
            });
        }

        // Guest checkout is allowed.
        // If a user is logged in, make sure they own the order
        // unless they are an admin.
        if (req.user) {
            const isAdmin =
                req.user.isAdmin === true ||
                req.user.isAdmin === "true" ||
                req.user.isAdmin === 1;

            if (!isAdmin) {
                const orderUserId =
                    order.user?.toString?.() || order.userId?.toString?.();

                if (orderUserId && orderUserId !== req.user.id.toString()) {
                    return res.status(403).json({
                        success: false,
                        message: "You are not allowed to pay for this order.",
                    });
                }
            }
        }

        if (order.payment?.status === "paid") {
            return res.status(200).json({
                success: true,
                paid: true,
                paymentRequired: false,
                message: "Order is already paid.",
                order,
            });
        }

        if (order.status === "cancelled") {
            return res.status(400).json({
                success: false,
                message: "Cancelled orders cannot be paid.",
            });
        }

        const method = String(paymentMethod || order.payment?.method || "cod")
            .trim()
            .toLowerCase();

        if (!allowedPaymentMethods.includes(method)) {
            return res.status(400).json({
                success: false,
                message: "Invalid payment method.",
            });
        }

        console.log("PAYMENT METHOD:", method);

        // Make sure the selected payment method is stored.
        order.payment.method = method;

        /*
         * STRIPE / KLARNA
         *
         * Klarna is handled through Stripe Checkout.
         */
        if (method === "stripe" || method === "klarna") {
            const frontendUrl = process.env.FRONTEND_URL;

            if (!frontendUrl) {
                return res.status(500).json({
                    success: false,
                    message: "FRONTEND_URL is not configured.",
                });
            }

            console.log("CREATING STRIPE CHECKOUT SESSION...");

            const session = await createStripeCheckoutSession({
                order,
                frontendUrl,
            });

            console.log("STRIPE SESSION RESULT:", {
                id: session?.id,
                url: session?.url,
                checkoutUrl: session?.checkoutUrl,
                dataUrl: session?.data?.url,
            });

            const checkoutUrl =
                session?.url || session?.checkoutUrl || session?.data?.url;

            if (!checkoutUrl) {
                console.error("STRIPE SESSION HAS NO URL:", session);

                return res.status(500).json({
                    success: false,
                    message:
                        "Stripe Checkout session was created, but no checkout URL was returned.",
                });
            }

            order.payment.provider = "stripe";
            order.payment.stripeSessionId = session.id;
            order.payment.providerStatus = "created";
            order.payment.lastUpdatedAt = new Date();

            await order.save();

            return res.status(200).json({
                success: true,
                paymentRequired: true,
                paymentMethod: method,
                checkoutUrl,
                sessionId: session.id,
                order,
            });
        }

        /*
         * SWISH
         */
        if (method === "swish") {
            console.log("CREATING SWISH PAYMENT...");

            const payment = await createSwishPayment({
                order,
            });

            console.log("SWISH PAYMENT RESULT:", payment);

            const paymentId =
                payment?.paymentId || payment?.id || payment?.data?.paymentId;

            if (!paymentId) {
                return res.status(500).json({
                    success: false,
                    message: "Swish payment was created, but no payment ID was returned.",
                });
            }

            order.payment.provider = "swish";
            order.payment.swishPaymentId = paymentId;
            order.payment.providerStatus = "created";
            order.payment.lastUpdatedAt = new Date();

            await order.save();

            return res.status(200).json({
                success: true,
                paymentRequired: true,
                paymentMethod: method,
                paymentId,
                order,
            });
        }

        /*
         * CASH ON DELIVERY
         */
        if (method === "cod") {
            order.payment.provider = "cod";
            order.payment.status = "pending";
            order.payment.providerStatus = "pending";
            order.payment.lastUpdatedAt = new Date();

            await order.save();

            return res.status(200).json({
                success: true,
                paymentRequired: false,
                paymentMethod: "cod",
                order,
            });
        }

        return res.status(400).json({
            success: false,
            message: `Unsupported payment method: ${method}`,
        });
    } catch (error) {
        console.error("CREATE PAYMENT ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error?.message || "Failed to create payment.",
        });
    }
};

// =====================================================
// STRIPE WEBHOOK
// =====================================================

export const stripeWebhook = async (req, res) => {
    try {
        const signature = req.headers["stripe-signature"];

        if (!signature) {
            return res.status(400).send("Missing Stripe signature");
        }

        const event = constructStripeWebhookEvent(req.body, signature);

        console.log("STRIPE EVENT:", event.type);

        if (
            event.type === "checkout.session.completed" ||
            event.type === "checkout.session.async_payment_succeeded"
        ) {
            const session = event.data.object;

            // Do not finalize a Checkout session until Stripe confirms payment.
            if (session.payment_status !== "paid") {
                return res.json({
                    received: true,
                    paymentPending: true,
                });
            }

            // The order ID is stored on the Checkout Session metadata.
            // client_reference_id is a second, independent fallback.
            const orderId = session.metadata?.orderId || session.client_reference_id;

            if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
                console.error(
                    "Stripe Checkout session has no valid order reference:",
                    session.id,
                );

                // Do not acknowledge an event that cannot be matched to an order.
                // A non-2xx response lets Stripe retry after the issue is fixed.
                return res
                    .status(500)
                    .send("Stripe order reference is missing or invalid");
            }

            const order = await Order.findById(orderId);

            if (!order) {
                console.error("Stripe webhook order not found:", orderId);
                return res
                    .status(500)
                    .send("Order not found for Stripe Checkout session");
            }

            if (
                order.payment?.stripeSessionId &&
                order.payment.stripeSessionId !== session.id
            ) {
                console.error("Stripe session does not match order:", orderId);
                return res.status(400).send("Stripe session mismatch");
            }

            const metadataOrderId =
                session.metadata?.orderId || session.client_reference_id;

            if (metadataOrderId !== order._id.toString()) {
                return res.status(400).send("Stripe order reference mismatch");
            }

            const expectedStripeAmount = Math.round(
                Number(order.pricing?.total) * 100,
            );

            if (
                !Number.isFinite(expectedStripeAmount) ||
                session.amount_total !== expectedStripeAmount ||
                String(session.currency || "").toLowerCase() !== "sek"
            ) {
                console.error("Stripe amount/currency mismatch:", {
                    orderId,
                    expectedStripeAmount,
                    receivedAmount: session.amount_total,
                    receivedCurrency: session.currency,
                });
                return res.status(400).send("Stripe amount or currency mismatch");
            }

            const stripePaymentIntentId =
                typeof session.payment_intent === "string"
                    ? session.payment_intent
                    : session.payment_intent?.id || null;

            await finalizePaidOrder(
                orderId,

                {
                    provider: "stripe",

                    providerStatus: "paid",

                    stripeSessionId: session.id,

                    stripePaymentIntentId,
                },
            );
        }

        if (event.type === "checkout.session.async_payment_failed") {
            const session = event.data.object;

            const orderId = session.metadata?.orderId;

            if (orderId) {
                await Order.findByIdAndUpdate(
                    orderId,

                    {
                        $set: {
                            "payment.status": "failed",

                            "payment.providerStatus": "failed",

                            "payment.lastUpdatedAt": new Date(),
                        },
                    },
                );
            }
        }

        // =================================================
        // REFUND: keep provider event idempotent and queue a separate
        // accounting event. Partial refunds do not mark the full order refunded.
        // =================================================
        if (event.type === "charge.refunded") {
            const charge = event.data.object;
            const paymentIntentId =
                typeof charge.payment_intent === "string"
                    ? charge.payment_intent
                    : charge.payment_intent?.id;

            if (!paymentIntentId) {
                console.error("Stripe refund event has no PaymentIntent:", event.id);
                return res.status(500).send("Refund PaymentIntent is missing");
            }

            const order = await Order.findOne({
                "payment.stripePaymentIntentId": paymentIntentId,
            });

            if (!order) {
                console.error("No order found for Stripe refund:", event.id);
                return res.status(500).send("Order for refund was not found");
            }

            // Stripe includes the refund objects on the charge. Use the refund
            // metadata to connect a successful provider refund to its exact
            // Harraga Shop return request.
            const chargeRefunds = Array.isArray(charge.refunds?.data)
                ? charge.refunds.data
                : [];

            const matchingReturnRefunds = chargeRefunds.filter((stripeRefund) => {
                const metadataOrderId = stripeRefund.metadata?.orderId;
                const metadataReturnId = stripeRefund.metadata?.returnId;

                return (
                    stripeRefund.status === "succeeded" &&
                    metadataOrderId === order._id.toString() &&
                    metadataReturnId &&
                    mongoose.Types.ObjectId.isValid(metadataReturnId)
                );
            });

            const refundedOre = Number(charge.amount_refunded);
            const chargedOre = Number(charge.amount);
            const currency = String(charge.currency || "").toLowerCase();

            if (
                !Number.isSafeInteger(refundedOre) ||
                !Number.isSafeInteger(chargedOre) ||
                refundedOre < 0 ||
                chargedOre <= 0 ||
                refundedOre > chargedOre ||
                currency !== "sek"
            ) {
                console.error("Invalid Stripe refund amount/currency:", event.id);
                return res.status(400).send("Invalid refund amount or currency");
            }

            // Stripe's amount_refunded is cumulative. Queue only the increase
            // since the last saved amount, otherwise sequential partial refunds
            // could be posted twice in accounting.
            const previouslyRefundedOre = Math.round(
                Number(order.payment?.refundedAmount || 0) * 100,
            );
            const refundDeltaOre = refundedOre - previouslyRefundedOre;

            // Store one accounting outbox event per Stripe event ID. The unique
            // idempotency key prevents duplicate exports if Stripe retries delivery.
            if (refundDeltaOre > 0) {
                await enqueueRefundEventForFortnox({
                    order,
                    stripeEventId: event.id,
                    paymentIntentId,
                    refundedOre: refundDeltaOre,
                    cumulativeRefundedOre: refundedOre,
                    chargedOre,
                    currency: "SEK",
                    refundedAt: charge.created
                        ? new Date(Number(charge.created) * 1000)
                        : new Date(),
                });
            }

            order.payment.refundedAmount = refundedOre / 100;
            order.payment.refundStatus =
                refundedOre === chargedOre ? "refunded" : "partial";
            order.payment.status = refundedOre === chargedOre ? "refunded" : "paid";
            order.payment.provider = "stripe";
            order.payment.providerStatus = order.payment.refundStatus;
            order.payment.lastRefundAt = new Date();
            order.payment.lastUpdatedAt = new Date();

            // Persist each successful Stripe refund once for the admin audit trail.
            if (!Array.isArray(order.payment.refundHistory)) {
                order.payment.refundHistory = [];
            }
            for (const stripeRefund of chargeRefunds) {
                if (stripeRefund.status !== "succeeded" || !stripeRefund.id) continue;
                const alreadyRecorded = order.payment.refundHistory.some(
                    (entry) => entry.providerRefundId === stripeRefund.id,
                );
                if (alreadyRecorded) continue;
                const metadataReturnId = stripeRefund.metadata?.returnId;
                order.payment.refundHistory.push({
                    returnId: metadataReturnId && mongoose.Types.ObjectId.isValid(metadataReturnId)
                        ? metadataReturnId
                        : null,
                    method: "stripe",
                    amount: Number(stripeRefund.amount || 0) / 100,
                    currency: String(stripeRefund.currency || "sek").toUpperCase(),
                    reference: stripeRefund.id,
                    note: "Stripe refund confirmed by webhook.",
                    status: "succeeded",
                    providerRefundId: stripeRefund.id,
                    createdAt: stripeRefund.created
                        ? new Date(Number(stripeRefund.created) * 1000)
                        : new Date(),
                    createdBy: null,
                });
            }
            await order.save();

            // Only mark a return as refunded after Stripe reports its
            // corresponding refund as succeeded. This update is isolated to
            // the subdocument so it cannot overwrite the payment totals above.
            for (const stripeRefund of matchingReturnRefunds) {
                const returnRequest = order.returnRequests.id(
                    stripeRefund.metadata.returnId,
                );

                if (
                    returnRequest &&
                    returnRequest.status === "inspected" &&
                    Number(stripeRefund.amount) > 0
                ) {
                    await Order.updateOne(
                        {
                            _id: order._id,
                            "returnRequests._id": returnRequest._id,
                            "returnRequests.status": "inspected",
                        },
                        {
                            $set: {
                                "returnRequests.$.status": "refunded",
                            },
                        },
                    );
                }
            }

            console.log(
                "Stripe refund queued for Fortnox:",
                order.orderNumber,
                order.payment.refundStatus,
                `${(refundedOre / 100).toFixed(2)} SEK`,
            );
        }

        return res.json({
            received: true,
        });
    } catch (error) {
        console.error("STRIPE WEBHOOK ERROR:", error);

        return res.status(400).send(`Webhook Error: ${error.message}`);
    }
};

// =====================================================
// SWISH CALLBACK
// =====================================================

export const swishCallback = async (req, res) => {
    try {
        const callbackData = req.body || {};

        console.log("SWISH CALLBACK:", callbackData);

        const paymentReference =
            callbackData.paymentReference ||
            callbackData.payeePaymentReference ||
            callbackData.reference;

        if (!paymentReference) {
            return res.status(400).json({
                success: false,

                message: "Missing Swish payment reference",
            });
        }

        // =========================
        // FIND ORDER
        // =========================

        const order = await Order.findOne({
            $or: [
                {
                    "payment.swishPaymentId": paymentReference,
                },

                {
                    orderNumber: paymentReference,
                },
            ],
        });

        if (!order) {
            console.error("Swish callback order not found:", paymentReference);

            return res.status(404).json({
                success: false,

                message: "Order not found",
            });
        }

        // =========================
        // VERIFY WITH SWISH
        // =========================

        if (!order.payment?.swishPaymentId) {
            return res.status(400).json({
                success: false,
                message: "Order has no Swish payment ID",
            });
        }

        let swishStatus;

        try {
            // Callback data is only a notification. Payment state must be
            // confirmed by fetching the payment directly from Swish.
            swishStatus = await getSwishPayment(order.payment.swishPaymentId);
        } catch (error) {
            console.error("Failed to verify Swish payment:", error);

            return res.status(502).json({
                success: false,
                message: "Could not verify payment with Swish",
            });
        }

        const swishData = swishStatus?.data || {};
        const status = String(
            swishData.status || swishStatus?.status || "",
        ).toUpperCase();

        const expectedSwishAmount = Math.round(Number(order.pricing?.total) * 100);
        const receivedSwishAmount = Number(swishData.amount) * 100;
        const swishReferenceMatches =
            String(swishData.payeePaymentReference || "") ===
            String(order.orderNumber || "");

        const swishPaymentDetailsMatch =
            Number.isFinite(expectedSwishAmount) &&
            Number.isFinite(receivedSwishAmount) &&
            Math.round(receivedSwishAmount) === expectedSwishAmount &&
            String(swishData.currency || "").toUpperCase() === "SEK" &&
            swishReferenceMatches;

        // =========================
        // PAID
        // =========================

        if (status === "PAID" || status === "COMPLETED") {
            if (!swishPaymentDetailsMatch) {
                console.error("Swish payment details do not match order:", {
                    orderNumber: order.orderNumber,
                    expectedAmountOre: expectedSwishAmount,
                    receivedAmount: swishData.amount,
                    receivedCurrency: swishData.currency,
                    receivedReference: swishData.payeePaymentReference,
                });

                return res.status(400).json({
                    success: false,
                    message: "Swish payment details do not match the order",
                });
            }

            await finalizePaidOrder(
                order._id,

                {
                    provider: "swish",

                    providerStatus: status,

                    swishPaymentId: order.payment.swishPaymentId,
                },
            );
        }

        // =========================
        // DECLINED / ERROR
        // =========================

        if (["DECLINED", "ERROR", "CANCELLED"].includes(status)) {
            order.payment.status = "failed";

            order.payment.providerStatus = status;

            order.payment.lastUpdatedAt = new Date();

            await order.save();
        }

        return res.status(200).json({
            success: true,
        });
    } catch (error) {
        console.error("SWISH CALLBACK ERROR:", error);

        return res.status(500).json({
            success: false,

            message: "Swish callback failed",
        });
    }
};

// =====================================================
// GET PAYMENT STATUS
// =====================================================

export const getPaymentStatus = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,

                message: "Invalid order ID",
            });
        }

        const order = await Order.findById(id);

        if (!order) {
            return res.status(404).json({
                success: false,

                message: "Order not found",
            });
        }

        // =========================
        // AUTH
        // =========================

        if (req.user) {
            const isAdmin = req.user.isAdmin === true;

            const isOwner =
                order.user && order.user.toString() === req.user._id.toString();

            if (!isAdmin && !isOwner) {
                return res.status(403).json({
                    success: false,

                    message: "Not authorized",
                });
            }
        }

        // =========================
        // STRIPE
        // =========================

        if (order.payment?.stripeSessionId) {
            try {
                const session = await getStripeCheckoutSession(
                    order.payment.stripeSessionId,
                );

                if (
                    session.payment_status === "paid" &&
                    order.payment.status !== "paid"
                ) {
                    const stripePaymentIntentId =
                        typeof session.payment_intent === "string"
                            ? session.payment_intent
                            : session.payment_intent?.id || null;

                    await finalizePaidOrder(
                        order._id,

                        {
                            provider: "stripe",

                            providerStatus: "paid",

                            stripeSessionId: session.id,

                            stripePaymentIntentId,
                        },
                    );

                    const updatedOrder = await Order.findById(id);

                    return res.json({
                        success: true,

                        paymentStatus: "paid",

                        order: updatedOrder,
                    });
                }
            } catch (error) {
                console.error("Stripe status check failed:", error);
            }
        }

        // =========================
        // SWISH
        // =========================

        if (order.payment?.swishPaymentId) {
            try {
                const swish = await getSwishPayment(order.payment.swishPaymentId);

                const swishData = swish?.data || {};
                const swishStatus = String(swishData.status || "").toUpperCase();

                const expectedSwishAmount = Math.round(
                    Number(order.pricing?.total) * 100,
                );
                const receivedSwishAmount = Number(swishData.amount) * 100;
                const swishDetailsMatch =
                    Number.isFinite(expectedSwishAmount) &&
                    Number.isFinite(receivedSwishAmount) &&
                    Math.round(receivedSwishAmount) === expectedSwishAmount &&
                    String(swishData.currency || "").toUpperCase() === "SEK" &&
                    String(swishData.payeePaymentReference || "") ===
                    String(order.orderNumber || "");

                if (
                    ["PAID", "COMPLETED"].includes(swishStatus) &&
                    order.payment.status !== "paid" &&
                    swishDetailsMatch
                ) {
                    await finalizePaidOrder(
                        order._id,

                        {
                            provider: "swish",

                            providerStatus: swishStatus,

                            swishPaymentId: order.payment.swishPaymentId,
                        },
                    );
                }
            } catch (error) {
                console.error("Swish status check failed:", error);
            }
        }

        const updatedOrder = await Order.findById(id);

        return res.json({
            success: true,

            paymentStatus: updatedOrder.payment.status,

            paymentMethod: updatedOrder.payment.method,

            order: updatedOrder,
        });
    } catch (error) {
        console.error("GET PAYMENT STATUS ERROR:", error);

        return res.status(500).json({
            success: false,

            message: "Failed to get payment status",
        });
    }
};

// =====================================================
// GET ALL ORDERS
// =====================================================

export const getAllOrders = async (req, res) => {
    try {
        const orders = await Order.find().sort({
            createdAt: -1,
        });

        return res.json({
            success: true,

            count: orders.length,

            orders,
        });
    } catch (error) {
        console.error("GET ORDERS ERROR:", error);

        return res.status(500).json({
            success: false,

            message: "Failed to fetch orders",
        });
    }
};

// =====================================================
// GET MY ORDERS
// =====================================================

export const getMyOrders = async (req, res) => {
    try {
        if (!req.user?._id) {
            return res.status(401).json({
                success: false,

                message: "Authentication required",
            });
        }

        const orders = await Order.find({
            user: req.user._id,
        }).sort({
            createdAt: -1,
        });

        return res.status(200).json({
            success: true,

            count: orders.length,

            orders,
        });
    } catch (error) {
        console.error("GET MY ORDERS ERROR:", error);

        return res.status(500).json({
            success: false,

            message: "Failed to fetch your orders",
        });
    }
};

// =====================================================
// GET MY SINGLE ORDER
// =====================================================

export const getMyOrderById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!req.user?._id) {
            return res.status(401).json({
                success: false,

                message: "Authentication required",
            });
        }

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,

                message: "Invalid order ID",
            });
        }

        const order = await Order.findOne({
            _id: id,

            user: req.user._id,
        });

        if (!order) {
            return res.status(404).json({
                success: false,

                message: "Order not found",
            });
        }

        return res.status(200).json({
            success: true,

            order,
        });
    } catch (error) {
        console.error("GET MY ORDER ERROR:", error);

        return res.status(500).json({
            success: false,

            message: "Failed to fetch your order",
        });
    }
};

// =====================================================
// GET SINGLE ORDER
// =====================================================

export const getOrderById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,

                message: "Invalid order ID",
            });
        }

        const order = await Order.findById(id);

        if (!order) {
            return res.status(404).json({
                success: false,

                message: "Order not found",
            });
        }

        if (req.user?.isAdmin === true) {
            return res.json({
                success: true,

                order,
            });
        }

        if (!req.user) {
            return res.status(401).json({
                success: false,

                message: "Authentication required",
            });
        }

        if (!order.user || order.user.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                success: false,

                message: "You are not authorized to view this order",
            });
        }

        return res.json({
            success: true,

            order,
        });
    } catch (error) {
        console.error("GET ORDER ERROR:", error);

        return res.status(500).json({
            success: false,

            message: "Error fetching order",
        });
    }
};

// =====================================================
// UPDATE ORDER STATUS
// =====================================================

export const updateOrderStatus = async (req, res) => {
    try {
        const { id } = req.params;

        const { status } = req.body;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,

                message: "Invalid order ID",
            });
        }

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,

                message: "Invalid order status",
            });
        }

        const order = await Order.findById(id);

        if (!order) {
            return res.status(404).json({
                success: false,

                message: "Order not found",
            });
        }

        const previousStatus = order.status || "pending";

        const statusChanged = previousStatus !== status;

        if (!statusChanged) {
            return res.status(200).json({
                success: true,

                message: "Order status is already set to this status",

                order,
            });
        }

        const possibleTransitions = allowedTransitions[previousStatus] || [];

        if (!possibleTransitions.includes(status)) {
            return res.status(400).json({
                success: false,

                message: `Invalid status transition from ${previousStatus} to ${status}`,
            });
        }

        // =========================
        // DO NOT SHIP UNPAID ORDER
        // =========================

        if (
            ["processing", "shipped", "delivered"].includes(status) &&
            order.payment?.method !== "cod" &&
            order.payment?.status !== "paid"
        ) {
            return res.status(400).json({
                success: false,

                message: "Order must be paid before it can be processed",
            });
        }

        // =========================
        // CANCEL
        // =========================

        if (status === "cancelled") {
            if (order.payment?.status === "paid") {
                return res.status(400).json({
                    success: false,

                    message: "Paid orders require a refund flow before cancellation",
                });
            }

            await restoreStock(order);
        }

        order.status = status;

        if (!Array.isArray(order.statusHistory)) {
            order.statusHistory = [];
        }

        order.statusHistory.push({
            status,

            changedAt: new Date(),

            changedBy: req.user?._id || null,
        });

        await order.save();

        await sendStatusEmail(order, status);

        return res.status(200).json({
            success: true,

            message: `Order status changed from ${previousStatus} to ${status}`,

            order,
        });
    } catch (error) {
        console.error("UPDATE ORDER STATUS ERROR:", error);

        return res.status(500).json({
            success: false,

            message: "Failed to update order status",
        });
    }
};

// =====================================================
// CANCEL MY ORDER
// =====================================================

export const cancelMyOrder = async (req, res) => {
    try {
        const { id } = req.params;

        if (!req.user?._id) {
            return res.status(401).json({
                success: false,

                message: "Authentication required",
            });
        }

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,

                message: "Invalid order ID",
            });
        }

        const order = await Order.findOne({
            _id: id,

            user: req.user._id,
        });

        if (!order) {
            return res.status(404).json({
                success: false,

                message: "Order not found",
            });
        }

        if (order.status === "cancelled") {
            return res.status(400).json({
                success: false,

                message: "Order is already cancelled",
            });
        }

        if (order.status !== "pending") {
            return res.status(400).json({
                success: false,

                message: `Order cannot be cancelled because its current status is ${order.status}`,
            });
        }

        if (order.payment?.status === "paid") {
            return res.status(400).json({
                success: false,

                message: "Paid orders require a refund flow",
            });
        }

        await restoreStock(order);

        order.status = "cancelled";

        if (!Array.isArray(order.statusHistory)) {
            order.statusHistory = [];
        }

        order.statusHistory.push({
            status: "cancelled",

            changedAt: new Date(),

            changedBy: req.user._id,
        });

        await order.save();

        await sendStatusEmail(order, "cancelled");

        return res.status(200).json({
            success: true,

            message: "Order cancelled successfully",

            order,
        });
    } catch (error) {
        console.error("CANCEL MY ORDER ERROR:", error);

        return res.status(500).json({
            success: false,

            message: "Failed to cancel order",
        });
    }
};

// =====================================================
// GET STRIPE PAYMENT STATUS BY SESSION ID
// =====================================================

export const getStripePaymentStatusBySession = async (req, res) => {
    try {
        const { sessionId } = req.params;

        if (!sessionId || !sessionId.startsWith("cs_")) {
            return res.status(400).json({
                success: false,
                message: "Invalid Stripe session ID",
            });
        }

        // Find the order using the stored Stripe session ID.
        const order = await Order.findOne({
            "payment.stripeSessionId": sessionId,
        });

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found for this Stripe session",
            });
        }

        // Verify payment directly with Stripe.
        const session = await getStripeCheckoutSession(sessionId);

        // Make sure the returned session and metadata belong to this order.
        if (
            session.id !== order.payment.stripeSessionId ||
            (session.metadata?.orderId || session.client_reference_id) !==
            order._id.toString()
        ) {
            return res.status(400).json({
                success: false,
                message: "Stripe session/order mismatch",
            });
        }

        const expectedAmount = Math.round(Number(order.pricing?.total) * 100);

        if (
            session.amount_total !== expectedAmount ||
            String(session.currency || "").toLowerCase() !== "sek"
        ) {
            return res.status(400).json({
                success: false,
                message: "Stripe amount or currency mismatch",
            });
        }

        if (session.payment_status === "paid") {
            if (order.payment.status !== "paid") {
                const stripePaymentIntentId =
                    typeof session.payment_intent === "string"
                        ? session.payment_intent
                        : session.payment_intent?.id || null;

                await finalizePaidOrder(order._id, {
                    provider: "stripe",
                    providerStatus: "paid",
                    stripeSessionId: session.id,
                    stripePaymentIntentId,
                });
            }

            const updatedOrder = await Order.findById(order._id);

            return res.status(200).json({
                success: true,
                paymentStatus: "paid",
                orderNumber: updatedOrder?.orderNumber || null,
            });
        }

        return res.status(200).json({
            success: true,
            paymentStatus: order.payment.status,
            orderNumber: order.orderNumber || null,
        });
    } catch (error) {
        console.error("GET STRIPE PAYMENT STATUS BY SESSION ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to verify Stripe payment",
        });
    }
};

// =====================================================
// RETURNS - CUSTOMER REQUESTS, GUEST EMAIL VERIFICATION
// AND ADMIN REVIEW
// =====================================================

const hashReturnToken = (token) =>
    crypto.createHash("sha256").update(token).digest("hex");

const validateReturnItems = (order, requestedItems) => {
    if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
        return { error: "Select at least one item to return." };
    }

    if (requestedItems.length > 50) {
        return { error: "Too many return items." };
    }

    const seen = new Set();
    const normalized = [];

    for (const requested of requestedItems) {
        const productId = String(requested?.productId || "");
        const quantity = Number(requested?.quantity);
        const reason = String(requested?.reason || "Other").trim().slice(0, 500);

        if (!mongoose.Types.ObjectId.isValid(productId)) {
            return { error: "A return item has an invalid product ID." };
        }
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
            return { error: "Return quantities must be whole numbers between 1 and 100." };
        }
        if (seen.has(productId)) {
            return { error: "Duplicate products are not allowed in one return request." };
        }
        seen.add(productId);

        const orderItem = order.items.find(
            (item) => String(item.productId) === productId,
        );
        if (!orderItem) {
            return { error: "A selected product does not belong to this order." };
        }

        const alreadyRequested = (order.returnRequests || []).reduce((total, request) => {
            if (["rejected", "cancelled"].includes(request.status)) return total;
            return total + (request.items || []).reduce((sum, item) =>
                String(item.productId) === productId ? sum + Number(item.quantity || 0) : sum,
                0);
        }, 0);

        if (alreadyRequested + quantity > Number(orderItem.quantity)) {
            return { error: `The requested return quantity exceeds the remaining quantity for ${orderItem.name}.` };
        }

        normalized.push({
            productId: orderItem.productId,
            name: orderItem.name,
            image: orderItem.image || "",
            quantity,
            unitPrice: Number(orderItem.price),
            reason: reason || "Other",
        });
    }

    return { items: normalized };
};

const createReturnRequestRecord = ({ items, note, tokenHash = null, tokenExpiresAt = null, status }) => ({
    items,
    note: String(note || "").trim().slice(0, 2000),
    status,
    verificationTokenHash: tokenHash,
    verificationTokenExpiresAt: tokenExpiresAt,
    verifiedAt: status === "submitted" ? new Date() : null,
    requestedAt: new Date(),
    reviewedAt: null,
    reviewedBy: null,
    adminNote: "",
});

const isOrderDelivered = (order) => order.status === "delivered";

// Logged-in customer: the authenticated user can request a return for their own delivered order.
export const createMyReturnRequest = async (req, res) => {
    try {
        const { id } = req.params;
        if (!req.user?._id) {
            return res.status(401).json({ success: false, message: "Authentication required." });
        }
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid order ID." });
        }

        const order = await Order.findOne({ _id: id, user: req.user._id });
        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found." });
        }
        if (!isOrderDelivered(order)) {
            return res.status(400).json({ success: false, message: "A return can only be requested for a delivered order." });
        }
        if (!order.customer?.email || !emailRegex.test(order.customer.email)) {
            return res.status(400).json({ success: false, message: "The order has no valid customer email address." });
        }

        const validation = validateReturnItems(order, req.body?.items);
        if (validation.error) {
            return res.status(400).json({ success: false, message: validation.error });
        }

        const request = createReturnRequestRecord({
            items: validation.items,
            note: req.body?.note,
            status: "submitted",
        });
        order.returnRequests.push(request);
        await order.save();

        return res.status(201).json({
            success: true,
            message: "Return request submitted successfully.",
            returnRequest: order.returnRequests[order.returnRequests.length - 1],
        });
    } catch (error) {
        console.error("CREATE CUSTOMER RETURN ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not submit the return request." });
    }
};

// Guest customer: never reveal whether an order exists. A valid matching order receives a one-time email link.
export const createGuestReturnRequest = async (req, res) => {
    try {
        const orderNumber = String(req.body?.orderNumber || "").trim();
        const email = String(req.body?.email || "").trim().toLowerCase();

        if (!orderNumber || !emailRegex.test(email)) {
            return res.status(400).json({ success: false, message: "Enter a valid order number and email address." });
        }

        const genericResponse = {
            success: true,
            message: "If the order details match, a verification email will be sent.",
        };

        const order = await Order.findOne({
            orderNumber,
            user: null,
            "customer.email": email,
        });
        if (!order || !isOrderDelivered(order)) {
            return res.status(202).json(genericResponse);
        }

        const validation = validateReturnItems(order, req.body?.items);
        if (validation.error) {
            return res.status(400).json({ success: false, message: validation.error });
        }

        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = hashReturnToken(rawToken);
        const tokenExpiresAt = new Date(Date.now() + 30 * 60 * 1000);

        const request = createReturnRequestRecord({
            items: validation.items,
            note: req.body?.note,
            tokenHash,
            tokenExpiresAt,
            status: "pending_verification",
        });
        order.returnRequests.push(request);
        await order.save();

        const frontendUrl = process.env.FRONTEND_URL;
        if (!frontendUrl) {
            // Remove the unverified request if the required email link cannot be constructed.
            order.returnRequests.id(order.returnRequests[order.returnRequests.length - 1]._id)?.deleteOne();
            await order.save();
            return res.status(500).json({ success: false, message: "FRONTEND_URL is not configured." });
        }

        const verificationUrl = `${frontendUrl.replace(/\/$/, "")}/verify-return/${rawToken}`;
        try {
            await sendReturnVerificationEmail(email, verificationUrl, order.orderNumber);
        } catch (mailError) {
            order.returnRequests.id(order.returnRequests[order.returnRequests.length - 1]._id)?.deleteOne();
            await order.save();
            console.error("RETURN VERIFICATION EMAIL ERROR:", mailError?.message || mailError);
            return res.status(503).json({ success: false, message: "Could not send the verification email. Please try again later." });
        }

        return res.status(202).json(genericResponse);
    } catch (error) {
        console.error("CREATE GUEST RETURN ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not process the return request." });
    }
};

// Public endpoint used by the one-time link sent to the guest's email.
export const verifyGuestReturnRequest = async (req, res) => {
    try {
        const token = String(req.params?.token || "");
        if (!/^[a-f0-9]{64}$/i.test(token)) {
            return res.status(400).json({ success: false, message: "Invalid or expired verification link." });
        }

        const tokenHash = hashReturnToken(token);
        const order = await Order.findOne({
            returnRequests: {
                $elemMatch: {
                    verificationTokenHash: tokenHash,
                    status: "pending_verification",
                    verificationTokenExpiresAt: { $gt: new Date() },
                },
            },
        }).select("+returnRequests.verificationTokenHash +returnRequests.verificationTokenExpiresAt");

        if (!order) {
            return res.status(400).json({ success: false, message: "Invalid, expired, or already used verification link." });
        }

        const request = order.returnRequests.find(
            (entry) => entry.verificationTokenHash === tokenHash &&
                entry.status === "pending_verification" &&
                entry.verificationTokenExpiresAt > new Date(),
        );
        if (!request) {
            return res.status(400).json({ success: false, message: "Invalid, expired, or already used verification link." });
        }

        request.status = "submitted";
        request.verifiedAt = new Date();
        request.verificationTokenHash = null;
        request.verificationTokenExpiresAt = null;
        await order.save();

        return res.status(200).json({
            success: true,
            message: "Your return request has been verified and submitted.",
            orderNumber: order.orderNumber,
            returnRequestId: request._id,
        });
    } catch (error) {
        console.error("VERIFY GUEST RETURN ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not verify the return request." });
    }
};

// Customer's return requests are only returned for their own orders.
export const getMyReturnRequests = async (req, res) => {
    try {
        if (!req.user?._id) {
            return res.status(401).json({ success: false, message: "Authentication required." });
        }
        const orders = await Order.find(
            { user: req.user._id, "returnRequests.0": { $exists: true } },
            { orderNumber: 1, returnRequests: 1, status: 1, createdAt: 1 },
        ).sort({ createdAt: -1 });
        return res.status(200).json({ success: true, returns: orders });
    } catch (error) {
        console.error("GET MY RETURNS ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not fetch your return requests." });
    }
};

// Admin only: list return requests, including guest requests.
export const getAllReturnRequests = async (req, res) => {
    try {
        const orders = await Order.find(
            { "returnRequests.0": { $exists: true } },
            { orderNumber: 1, customer: 1, user: 1, payment: 1, returnRequests: 1, status: 1, createdAt: 1 },
        ).sort({ createdAt: -1 });
        return res.status(200).json({ success: true, count: orders.length, returns: orders });
    } catch (error) {
        console.error("GET ALL RETURNS ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not fetch return requests." });
    }
};

// Admin review only. Approval does NOT issue a payment-provider refund automatically.
export const reviewReturnRequest = async (req, res) => {
    try {
        const { id, returnId } = req.params;
        const decision = String(req.body?.decision || "").toLowerCase();
        const adminNote = String(req.body?.adminNote || "").trim().slice(0, 2000);

        if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(returnId)) {
            return res.status(400).json({ success: false, message: "Invalid order or return ID." });
        }
        if (!["approved", "rejected"].includes(decision)) {
            return res.status(400).json({ success: false, message: "Decision must be approved or rejected." });
        }

        const order = await Order.findById(id);
        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found." });
        }
        const request = order.returnRequests.id(returnId);
        if (!request) {
            return res.status(404).json({ success: false, message: "Return request not found." });
        }
        if (request.status !== "submitted") {
            return res.status(409).json({ success: false, message: "Only verified, submitted return requests can be reviewed." });
        }

        request.status = decision;
        request.adminNote = adminNote;
        request.reviewedAt = new Date();
        request.reviewedBy = req.user?._id || null;
        await order.save();

        return res.status(200).json({
            success: true,
            message: `Return request ${decision}. No payment refund has been issued.`,
            returnRequest: request,
        });
    } catch (error) {
        console.error("REVIEW RETURN ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not review the return request." });
    }
};


// =====================================================
// ISSUE REFUND FOR AN INSPECTED RETURN (STRIPE / KLARNA)
// A refund is only marked completed when Stripe confirms "succeeded".
// The Stripe webhook remains the source of truth for order refund totals
// and the Fortnox refund outbox event.
// =====================================================

export const refundReturnRequest = async (req, res) => {
    try {
        const { id, returnId } = req.params;

        if (
            !mongoose.Types.ObjectId.isValid(id) ||
            !mongoose.Types.ObjectId.isValid(returnId)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid order or return ID.",
            });
        }

        const order = await Order.findById(id);
        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found.",
            });
        }

        const request = order.returnRequests.id(returnId);
        if (!request) {
            return res.status(404).json({
                success: false,
                message: "Return request not found.",
            });
        }

        if (request.status === "refunded") {
            return res.status(409).json({
                success: false,
                message: "This return request has already been refunded.",
            });
        }

        if (request.status !== "inspected") {
            return res.status(409).json({
                success: false,
                message: "The returned goods must be received and inspected before a refund can be issued.",
            });
        }

        if (order.payment?.status !== "paid") {
            return res.status(409).json({
                success: false,
                message: "The order must have a confirmed payment before it can be refunded.",
            });
        }

        // Swish and cash-on-delivery refunds are not initiated automatically.
        // Do not pretend that these provider refunds have been completed.
        if (
            !["stripe", "klarna"].includes(order.payment?.method) ||
            !order.payment?.stripePaymentIntentId
        ) {
            return res.status(409).json({
                success: false,
                message: "Automatic refunds are currently available only for Stripe/Klarna payments with a saved PaymentIntent. Swish and cash-on-delivery refunds must be handled manually.",
            });
        }

        const returnAmountOre = Math.round(
            (request.items || []).reduce((total, item) => {
                const unitPrice = Number(item.unitPrice);
                const quantity = Number(item.quantity);

                if (
                    !Number.isFinite(unitPrice) ||
                    unitPrice < 0 ||
                    !Number.isInteger(quantity) ||
                    quantity < 1
                ) {
                    throw new Error("Return request contains invalid item pricing or quantity.");
                }

                return total + unitPrice * quantity;
            }, 0) * 100,
        );

        if (!Number.isSafeInteger(returnAmountOre) || returnAmountOre <= 0) {
            return res.status(400).json({
                success: false,
                message: "The calculated return amount is invalid.",
            });
        }

        const chargedAmountOre = Math.round(Number(order.pricing?.total) * 100);
        const alreadyRefundedOre = Math.round(
            Number(order.payment?.refundedAmount || 0) * 100,
        );
        const remainingRefundableOre = chargedAmountOre - alreadyRefundedOre;

        if (
            !Number.isSafeInteger(chargedAmountOre) ||
            chargedAmountOre <= 0 ||
            returnAmountOre > remainingRefundableOre
        ) {
            return res.status(409).json({
                success: false,
                message: "The return amount exceeds the remaining refundable order balance.",
            });
        }

        // The deterministic key makes retries safe if the network response is lost.
        const refund = await createStripeRefund({
            paymentIntentId: order.payment.stripePaymentIntentId,
            amountOre: returnAmountOre,
            idempotencyKey: `harraga-return-${order._id}-${request._id}`,
            metadata: {
                orderId: order._id.toString(),
                returnId: request._id.toString(),
                type: "harraga_return",
            },
        });

        if (refund.status === "succeeded") {
            // Update only the return subdocument. The Stripe webhook may
            // concurrently update payment.refundedAmount; saving the older
            // full order document here could overwrite that webhook update.
            await Order.updateOne(
                {
                    _id: id,
                    "returnRequests._id": returnId,
                },
                {
                    $set: {
                        "returnRequests.$.status": "refunded",
                    },
                },
            );

            const updatedOrder = await Order.findById(id);
            const updatedRequest = updatedOrder?.returnRequests.id(returnId);

            return res.status(200).json({
                success: true,
                message: "Stripe confirmed the refund.",
                refund: {
                    id: refund.id,
                    status: refund.status,
                    amount: Number(refund.amount) / 100,
                    currency: String(refund.currency || "sek").toUpperCase(),
                },
                returnRequest: updatedRequest,
            });
        }

        // Pending provider refunds remain inspected until Stripe confirms success.
        return res.status(202).json({
            success: true,
            message: "The refund request was accepted by Stripe and is awaiting confirmation. The return has not been marked as refunded.",
            refund: {
                id: refund.id,
                status: refund.status,
                amount: Number(refund.amount) / 100,
                currency: String(refund.currency || "sek").toUpperCase(),
            },
            returnRequest: request,
        });
    } catch (error) {
        console.error("ISSUE RETURN REFUND ERROR:", error);
        return res.status(500).json({
            success: false,
            message: error?.message || "Could not issue the return refund.",
        });
    }
};


// =====================================================
// RECORD A MANUAL REFUND (SWISH / BANK TRANSFER)
// Only records a refund after the administrator confirms the money was sent.
// Amount is entered by the admin, allowing product + eligible shipping refunds.
// =====================================================
export const recordManualReturnRefund = async (req, res) => {
    try {
        const { id, returnId } = req.params;
        const method = String(req.body?.method || "").trim().toLowerCase();
        const reference = String(req.body?.reference || "").trim().slice(0, 200);
        const note = String(req.body?.note || "").trim().slice(0, 1000);
        const amount = Number(req.body?.amount);

        if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(returnId)) {
            return res.status(400).json({ success: false, message: "Invalid order or return ID." });
        }
        if (!["swish", "bank_transfer"].includes(method)) {
            return res.status(400).json({ success: false, message: "Choose Swish or bank transfer." });
        }
        if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) !== amount * 100) {
            return res.status(400).json({ success: false, message: "Enter a valid refund amount with at most two decimals." });
        }

        const order = await Order.findById(id);
        if (!order) return res.status(404).json({ success: false, message: "Order not found." });
        const request = order.returnRequests.id(returnId);
        if (!request) return res.status(404).json({ success: false, message: "Return request not found." });
        if (request.status !== "inspected") {
            return res.status(409).json({ success: false, message: "The returned goods must be inspected before recording a refund." });
        }
        if (order.payment?.status !== "paid" && order.payment?.status !== "refunded") {
            return res.status(409).json({ success: false, message: "The order must have a confirmed payment before it can be refunded." });
        }
        if (order.payment?.provider === "stripe") {
            return res.status(409).json({ success: false, message: "This order was paid through Stripe. Use the Stripe refund action so the provider and order records stay synchronized." });
        }

        const amountCents = Math.round(amount * 100);
        const orderTotalCents = Math.round(Number(order.pricing?.total || 0) * 100);
        const alreadyRefundedCents = Math.round(Number(order.payment?.refundedAmount || 0) * 100);
        const returnAlreadyRefundedCents = Math.round(Number(request.refundAmount || 0) * 100);
        const returnValueCents = Math.round((request.items || []).reduce((sum, item) => sum + Number(item.unitPrice || 0) * Number(item.quantity || 0), 0) * 100);

        if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > orderTotalCents - alreadyRefundedCents) {
            return res.status(409).json({ success: false, message: "The amount exceeds the order's remaining refundable balance." });
        }
        if (amountCents > returnValueCents - returnAlreadyRefundedCents) {
            return res.status(409).json({ success: false, message: "The amount exceeds the remaining value of this return request. Add shipping only if it is refundable and included in the return allowance." });
        }

        // Compare-and-set prevents two admin requests from recording against the same old balance.
        const updated = await Order.findOneAndUpdate(
            {
                _id: id,
                "payment.refundedAmount": Number(order.payment?.refundedAmount || 0),
                "returnRequests._id": returnId,
                "returnRequests.status": "inspected",
                "returnRequests.refundAmount": Number(request.refundAmount || 0),
            },
            {
                $inc: { "payment.refundedAmount": amount, "returnRequests.$.refundAmount": amount },
                $set: {
                    "payment.refundStatus": alreadyRefundedCents + amountCents >= orderTotalCents ? "refunded" : "partial",
                    "payment.status": alreadyRefundedCents + amountCents >= orderTotalCents ? "refunded" : "paid",
                    "payment.providerStatus": "manual_refund_recorded",
                    "payment.lastRefundAt": new Date(),
                    "payment.lastUpdatedAt": new Date(),
                    "returnRequests.$.refundMethod": method,
                    "returnRequests.$.refundedAt": new Date(),
                },
                $push: {
                    "payment.refundHistory": {
                        returnId,
                        method,
                        amount,
                        currency: "SEK",
                        reference,
                        note,
                        status: "succeeded",
                        createdAt: new Date(),
                        createdBy: req.user?._id || null,
                    },
                },
            },
            { new: true, runValidators: true },
        );

        if (!updated) {
            return res.status(409).json({ success: false, message: "The refund data changed or this return was already updated. Refresh the return list and check the refund history." });
        }

        const updatedRequest = updated.returnRequests.id(returnId);
        if (Number(updatedRequest.refundAmount || 0) >= returnValueCents / 100 - 0.005) {
            updatedRequest.status = "refunded";
            await updated.save();
        }

        return res.status(200).json({
            success: true,
            message: "Manual refund recorded. This does not send money; it records that you have already paid the customer outside the webshop.",
            refund: { method, amount, currency: "SEK", reference, status: "succeeded" },
            returnRequest: updatedRequest,
            payment: updated.payment,
        });
    } catch (error) {
        console.error("RECORD MANUAL RETURN REFUND ERROR:", error);
        return res.status(500).json({ success: false, message: error?.message || "Could not record the manual refund." });
    }
};


// =====================================================
// PRIVATE RETURN LABEL: ADMIN UPLOAD, CUSTOMER DOWNLOAD
// Files are stored outside the public /uploads directory.
// =====================================================

export const uploadReturnLabel = async (req, res) => {
    let savedStorageKey = null;

    try {
        const { id, returnId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(returnId)) {
            return res.status(400).json({ success: false, message: "Invalid order or return ID." });
        }
        if (!req.file?.buffer) {
            return res.status(400).json({ success: false, message: "Select a PDF, JPG, or PNG return label." });
        }

        const order = await Order.findById(id);
        if (!order) return res.status(404).json({ success: false, message: "Order not found." });

        const request = order.returnRequests.id(returnId);
        if (!request) return res.status(404).json({ success: false, message: "Return request not found." });

        if (!["approved", "label_created"].includes(request.status)) {
            return res.status(409).json({
                success: false,
                message: "A return label can only be uploaded after the return has been approved.",
            });
        }

        const extensionByMime = {
            "application/pdf": ".pdf",
            "image/jpeg": ".jpg",
            "image/png": ".png",
        };
        const extension = extensionByMime[req.file.mimetype];
        if (!extension) {
            return res.status(400).json({ success: false, message: "Only PDF, JPG, and PNG files are allowed." });
        }

        const header = req.file.buffer.subarray(0, 8);
        const validSignature =
            (req.file.mimetype === "application/pdf" && header.subarray(0, 5).toString("ascii") === "%PDF-") ||
            (req.file.mimetype === "image/jpeg" && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) ||
            (req.file.mimetype === "image/png" && header.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])));

        if (!validSignature) {
            return res.status(400).json({ success: false, message: "The uploaded file content does not match its file type." });
        }

        await fs.mkdir(PRIVATE_RETURN_LABELS_DIR, { recursive: true });
        savedStorageKey = `${crypto.randomUUID()}${extension}`;
        await fs.writeFile(path.join(PRIVATE_RETURN_LABELS_DIR, savedStorageKey), req.file.buffer, {
            flag: "wx",
            mode: 0o600,
        });

        const previousStorageKey = request.returnLabel?.storageKey;
        request.returnLabel = {
            storageKey: savedStorageKey,
            originalName: path.basename(req.file.originalname || `return-label${extension}`).slice(0, 255),
            mimeType: req.file.mimetype,
            size: req.file.size,
            uploadedAt: new Date(),
            uploadedBy: req.user?._id || null,
        };
        request.status = "label_created";
        await order.save();

        if (previousStorageKey && previousStorageKey !== savedStorageKey) {
            await fs.unlink(path.join(PRIVATE_RETURN_LABELS_DIR, path.basename(previousStorageKey))).catch(() => { });
        }

        return res.status(200).json({
            success: true,
            message: "Return label uploaded. The customer can download it from their account.",
            returnRequest: request,
        });
    } catch (error) {
        if (savedStorageKey) {
            await fs.unlink(path.join(PRIVATE_RETURN_LABELS_DIR, savedStorageKey)).catch(() => { });
        }
        console.error("UPLOAD RETURN LABEL ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not upload the return label." });
    }
};

export const downloadReturnLabel = async (req, res) => {
    try {
        const { id, returnId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(returnId)) {
            return res.status(400).json({ success: false, message: "Invalid order or return ID." });
        }

        const order = await Order.findById(id).select("+returnRequests.returnLabel.storageKey");
        if (!order) return res.status(404).json({ success: false, message: "Order not found." });

        const isAdmin =
            req.user?.isAdmin === true ||
            req.user?.isAdmin === "true" ||
            req.user?.isAdmin === 1;
        const isOwner =
            Boolean(req.user?._id) &&
            Boolean(order.user) &&
            order.user.toString() === req.user._id.toString();

        if (!isAdmin && !isOwner) {
            return res.status(403).json({ success: false, message: "You are not allowed to download this return label." });
        }

        const request = order.returnRequests.id(returnId);
        if (!request?.returnLabel?.storageKey) {
            return res.status(404).json({ success: false, message: "No return label has been uploaded." });
        }

        const storageKey = path.basename(request.returnLabel.storageKey);
        const filePath = path.join(PRIVATE_RETURN_LABELS_DIR, storageKey);
        await fs.access(filePath);

        res.setHeader("Content-Type", request.returnLabel.mimeType || "application/octet-stream");
        res.setHeader("X-Content-Type-Options", "nosniff");
        return res.download(filePath, path.basename(request.returnLabel.originalName || "return-label"));
    } catch (error) {
        if (error?.code === "ENOENT") {
            return res.status(404).json({ success: false, message: "The return label file could not be found." });
        }
        console.error("DOWNLOAD RETURN LABEL ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not download the return label." });
    }
};

export const updateReturnRequestStatus = async (req, res) => {
    try {
        const { id, returnId } = req.params;
        const nextStatus = String(req.body?.status || "").trim().toLowerCase();

        if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(returnId)) {
            return res.status(400).json({ success: false, message: "Invalid order or return ID." });
        }
        if (!["in_transit", "received", "inspected"].includes(nextStatus)) {
            return res.status(400).json({
                success: false,
                message: "Status must be in_transit, received, or inspected.",
            });
        }

        // Include the private storage key for this status check. The schema
        // marks it select:false, so a normal findById() would hide it.
        const order = await Order.findById(id).select("+returnRequests.returnLabel.storageKey");
        if (!order) return res.status(404).json({ success: false, message: "Order not found." });

        const request = order.returnRequests.id(returnId);
        if (!request) return res.status(404).json({ success: false, message: "Return request not found." });

        const transitions = {
            label_created: "in_transit",
            in_transit: "received",
            received: "inspected",
        };
        if (transitions[request.status] !== nextStatus) {
            return res.status(409).json({
                success: false,
                message: `Invalid return status transition from ${request.status} to ${nextStatus}.`,
            });
        }
        if (nextStatus === "in_transit" && !request.returnLabel?.storageKey) {
            return res.status(409).json({
                success: false,
                message: "Upload the return label before marking the return as in transit.",
            });
        }

        request.status = nextStatus;
        if (nextStatus === "in_transit") request.shippedAt = new Date();
        if (nextStatus === "received") request.receivedAt = new Date();
        if (nextStatus === "inspected") request.inspectedAt = new Date();

        await order.save();
        return res.status(200).json({
            success: true,
            message: `Return status updated to ${nextStatus}.`,
            returnRequest: request,
        });
    } catch (error) {
        console.error("UPDATE RETURN STATUS ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not update the return status." });
    }
};
