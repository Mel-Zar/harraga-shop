import mongoose from "mongoose";

// Stores a durable, idempotent sales snapshot for later Fortnox export.
// This is an integration outbox only; it does not create accounting entries.
const fortnoxSyncSchema = new mongoose.Schema(
    {
        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order",
            required: true,
            unique: true,
        },
        orderNumber: {
            type: String,
            required: true,
            trim: true,
            maxlength: 50,
        },
        status: {
            type: String,
            enum: [
                "awaiting_configuration",
                "ready",
                "processing",
                "synced",
                "failed",
                "ignored",
            ],
            default: "awaiting_configuration",
            index: true,
        },
        currency: {
            type: String,
            required: true,
            enum: ["SEK"],
            default: "SEK",
        },
        paymentMethod: {
            type: String,
            required: true,
            trim: true,
            maxlength: 30,
        },
        paymentProvider: {
            type: String,
            default: "",
            trim: true,
            maxlength: 30,
        },
        paidAt: {
            type: Date,
            required: true,
        },
        amounts: {
            subtotalOre: { type: Number, required: true, min: 0 },
            taxOre: { type: Number, required: true, min: 0 },
            shippingOre: { type: Number, required: true, min: 0 },
            totalOre: { type: Number, required: true, min: 0 },
        },
        items: [
            {
                productId: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "Product",
                    default: null,
                },
                name: { type: String, required: true, trim: true, maxlength: 200 },
                unitPriceOre: { type: Number, required: true, min: 0 },
                quantity: { type: Number, required: true, min: 1 },
                lineTotalOre: { type: Number, required: true, min: 0 },
            },
        ],
        fortnoxDocumentId: {
            type: String,
            default: null,
            trim: true,
            maxlength: 200,
        },
        attempts: {
            type: Number,
            default: 0,
            min: 0,
        },
        lastAttemptAt: {
            type: Date,
            default: null,
        },
        lastError: {
            type: String,
            default: "",
            maxlength: 2000,
        },
        syncedAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

export default mongoose.model("FortnoxSync", fortnoxSyncSchema);
