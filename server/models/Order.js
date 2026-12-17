import mongoose from "mongoose";

const orderSchema =
    new mongoose.Schema(
        {
            // =========================
            // ORDER NUMBER
            // =========================
            orderNumber: {
                type:
                    String,

                required:
                    true,

                unique:
                    true,

                trim:
                    true,

                maxlength:
                    50,
            },


            // =========================
            // USER (OPTIONAL)
            // =========================
            user: {
                type:
                    mongoose.Schema.Types.ObjectId,

                ref:
                    "User",

                required:
                    false,

                default:
                    null,
            },


            // =========================
            // ORDER ITEMS
            // =========================
            items: [

                {

                    productId: {
                        type:
                            mongoose.Schema.Types.ObjectId,

                        ref:
                            "Product",

                        required:
                            true,
                    },


                    name: {
                        type:
                            String,

                        required:
                            true,

                        trim:
                            true,

                        minlength:
                            1,

                        maxlength:
                            200,
                    },


                    image: {
                        type:
                            String,

                        default:
                            "",

                        trim:
                            true,

                        maxlength:
                            2000,
                    },


                    price: {
                        type:
                            Number,

                        required:
                            true,

                        min:
                            0,

                        validate: {
                            validator:
                                Number.isFinite,

                            message:
                                "Price must be a valid number.",
                        },
                    },


                    quantity: {
                        type:
                            Number,

                        required:
                            true,

                        min:
                            1,

                        validate: {
                            validator:
                                Number.isInteger,

                            message:
                                "Quantity must be a whole number.",
                        },
                    },

                },

            ],


            // =========================
            // CUSTOMER
            // =========================
            customer: {

                name: {
                    type:
                        String,

                    required:
                        true,

                    trim:
                        true,

                    minlength:
                        1,

                    maxlength:
                        200,
                },


                email: {
                    type:
                        String,

                    trim:
                        true,

                    lowercase:
                        true,

                    default:
                        "",

                    maxlength:
                        320,
                },


                phone: {
                    type:
                        String,

                    required:
                        true,

                    trim:
                        true,

                    minlength:
                        3,

                    maxlength:
                        50,
                },


                address: {
                    type:
                        String,

                    required:
                        true,

                    trim:
                        true,

                    minlength:
                        1,

                    maxlength:
                        500,
                },


                city: {
                    type:
                        String,

                    default:
                        "",

                    trim:
                        true,

                    maxlength:
                        100,
                },


                postalCode: {
                    type:
                        String,

                    default:
                        "",

                    trim:
                        true,

                    maxlength:
                        20,
                },

            },


            // =========================
            // PRICING
            // =========================
            pricing: {

                subtotal: {
                    type:
                        Number,

                    required:
                        true,

                    min:
                        0,

                    validate: {
                        validator:
                            Number.isFinite,

                        message:
                            "Subtotal must be a valid number.",
                    },
                },


                tax: {
                    type:
                        Number,

                    default:
                        0,

                    min:
                        0,

                    validate: {
                        validator:
                            Number.isFinite,

                        message:
                            "Tax must be a valid number.",
                    },
                },


                shipping: {
                    type:
                        Number,

                    default:
                        0,

                    min:
                        0,

                    validate: {
                        validator:
                            Number.isFinite,

                        message:
                            "Shipping must be a valid number.",
                    },
                },


                total: {
                    type:
                        Number,

                    required:
                        true,

                    min:
                        0,

                    validate: {
                        validator:
                            Number.isFinite,

                        message:
                            "Total must be a valid number.",
                    },
                },

            },


            // =========================
            // PAYMENT
            // =========================
            payment: {

                method: {
                    type:
                        String,

                    enum: [
                        "cod",
                        "stripe",
                        "klarna",
                        "swish",
                    ],

                    default:
                        "cod",
                },


                status: {
                    type:
                        String,

                    enum: [
                        "pending",
                        "paid",
                        "failed",
                        "refunded",
                    ],

                    default:
                        "pending",
                },


                // =========================
                // PROVIDER REFERENCE
                // =========================
                provider: {
                    type:
                        String,

                    enum: [
                        "cod",
                        "stripe",
                        "swish",
                    ],

                    default:
                        "cod",
                },


                // Stripe Checkout Session ID
                stripeSessionId: {
                    type:
                        String,

                    default:
                        null,

                    trim:
                        true,

                    maxlength:
                        500,
                },


                // Stripe PaymentIntent ID
                stripePaymentIntentId: {
                    type:
                        String,

                    default:
                        null,

                    trim:
                        true,

                    maxlength:
                        500,
                },


                // Swish payment ID / instruction UUID
                swishPaymentId: {
                    type:
                        String,

                    default:
                        null,

                    trim:
                        true,

                    maxlength:
                        500,
                },


                // External provider status
                providerStatus: {
                    type:
                        String,

                    default:
                        null,

                    trim:
                        true,

                    maxlength:
                        100,
                },


                // Payment failure reason
                failureReason: {
                    type:
                        String,

                    default:
                        null,

                    trim:
                        true,

                    maxlength:
                        1000,
                },


                // When payment became successful
                paidAt: {
                    type:
                        Date,

                    default:
                        null,
                },


                // Refund totals are stored in SEK and updated from verified provider webhooks.
                refundedAmount: {
                    type: Number,
                    default: 0,
                    min: 0,
                },

                refundStatus: {
                    type: String,
                    enum: ["none", "partial", "refunded"],
                    default: "none",
                },

                lastRefundAt: {
                    type: Date,
                    default: null,
                },

                // Immutable audit trail for Stripe and manually completed refunds.
                refundHistory: [{
                    returnId: { type: mongoose.Schema.Types.ObjectId, default: null },
                    method: { type: String, enum: ["stripe", "swish", "bank_transfer"], required: true },
                    amount: { type: Number, required: true, min: 0.01 },
                    currency: { type: String, default: "SEK", uppercase: true, maxlength: 3 },
                    reference: { type: String, default: "", trim: true, maxlength: 200 },
                    note: { type: String, default: "", trim: true, maxlength: 1000 },
                    status: { type: String, enum: ["pending", "succeeded", "failed"], default: "succeeded" },
                    providerRefundId: { type: String, default: "", maxlength: 200 },
                    createdAt: { type: Date, default: Date.now },
                    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
                }],


                // Last provider update
                lastUpdatedAt: {
                    type:
                        Date,

                    default:
                        null,
                },

            },


            // =========================
            // RETURN REQUESTS
            // =========================
            returnRequests: [
                {
                    items: [
                        {
                            productId: {
                                type: mongoose.Schema.Types.ObjectId,
                                ref: "Product",
                                required: true,
                            },
                            name: { type: String, required: true, trim: true, maxlength: 200 },
                            image: { type: String, default: "", maxlength: 2000 },
                            quantity: { type: Number, required: true, min: 1, validate: Number.isInteger },
                            unitPrice: { type: Number, required: true, min: 0 },
                            reason: { type: String, default: "Other", trim: true, maxlength: 500 },
                        },
                    ],
                    note: { type: String, default: "", maxlength: 2000 },
                    status: {
                        type: String,
                        enum: [
                            "pending_verification",
                            "submitted",
                            "approved",
                            "label_created",
                            "in_transit",
                            "received",
                            "inspected",
                            "rejected",
                            "refunded",
                            "cancelled",
                        ],
                        required: true,
                        default: "submitted",
                    },
                    verificationTokenHash: { type: String, default: null, select: false },
                    verificationTokenExpiresAt: { type: Date, default: null, select: false },
                    requestedAt: { type: Date, default: Date.now },
                    verifiedAt: { type: Date, default: null },
                    reviewedAt: { type: Date, default: null },
                    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
                    adminNote: { type: String, default: "", maxlength: 2000 },

                    // Private return-label metadata. The file itself is stored
                    // outside the publicly served /uploads directory.
                    returnLabel: {
                        storageKey: { type: String, default: null, select: false },
                        originalName: { type: String, default: "", maxlength: 255 },
                        mimeType: {
                            type: String,
                            enum: ["application/pdf", "image/jpeg", "image/png", ""],
                            default: "",
                        },
                        size: { type: Number, default: 0, min: 0 },
                        uploadedAt: { type: Date, default: null },
                        uploadedBy: {
                            type: mongoose.Schema.Types.ObjectId,
                            ref: "User",
                            default: null,
                        },
                    },
                    trackingNumber: { type: String, default: "", trim: true, maxlength: 120 },
                    shippedAt: { type: Date, default: null },
                    receivedAt: { type: Date, default: null },
                    inspectedAt: { type: Date, default: null },
                    refundAmount: { type: Number, default: 0, min: 0 },
                    refundMethod: { type: String, enum: ["stripe", "swish", "bank_transfer", ""], default: "" },
                    refundedAt: { type: Date, default: null },
                },
            ],

            // =========================
            // STOCK TRACKING
            // =========================
            stockDeducted: {
                type:
                    Boolean,

                default:
                    false,
            },

            stockRestored: {
                type:
                    Boolean,

                default:
                    false,
            },


            // =========================
            // ORDER STATUS
            // =========================
            status: {
                type:
                    String,

                enum: [
                    "pending",
                    "processing",
                    "shipped",
                    "delivered",
                    "cancelled",
                ],

                default:
                    "pending",
            },


            // =========================
            // STATUS HISTORY
            // =========================
            statusHistory: [

                {

                    status: {
                        type:
                            String,

                        enum: [
                            "pending",
                            "processing",
                            "shipped",
                            "delivered",
                            "cancelled",
                        ],

                        required:
                            true,
                    },


                    changedAt: {
                        type:
                            Date,

                        default:
                            Date.now,

                        required:
                            true,
                    },


                    changedBy: {
                        type:
                            mongoose.Schema.Types.ObjectId,

                        ref:
                            "User",

                        default:
                            null,
                    },

                },

            ],


            // =========================
            // STATUS EMAIL TRACKING
            // =========================
            statusEmailNotifications: [

                {

                    status: {
                        type:
                            String,

                        enum: [
                            "pending",
                            "processing",
                            "shipped",
                            "delivered",
                            "cancelled",
                        ],

                        required:
                            true,
                    },


                    type: {
                        type:
                            String,

                        enum: [
                            "confirmation",
                            "status",
                        ],

                        default:
                            "status",
                    },


                    sentAt: {
                        type:
                            Date,

                        default:
                            Date.now,

                        required:
                            true,
                    },

                },

            ],

        },

        {
            timestamps:
                true,
        }
    );


// =========================
// INDEXES
// =========================
orderSchema.index({
    user: 1,
    createdAt: -1,
});

orderSchema.index({
    "customer.email": 1,
    createdAt: -1,
});

orderSchema.index({
    status: 1,
    createdAt: -1,
});

orderSchema.index({
    "payment.status": 1,
    createdAt: -1,
});

orderSchema.index({
    "payment.stripeSessionId": 1,
});

orderSchema.index({
    "payment.swishPaymentId": 1,
});

orderSchema.index({
    "returnRequests.status": 1,
    createdAt: -1,
});


// =========================
// ORDER MODEL
// =========================
export default mongoose.model(
    "Order",
    orderSchema
);