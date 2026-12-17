import mongoose from "mongoose";

// Separate immutable outbox events (for example refunds) from the one-per-order
// sales snapshot in FortnoxSync. A unique provider-event key makes webhook retries safe.
const fortnoxEventSchema = new mongoose.Schema(
    {
        idempotencyKey: { type: String, required: true, unique: true, trim: true, maxlength: 200 },
        eventType: { type: String, required: true, enum: ["refund"], index: true },
        orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, index: true },
        orderNumber: { type: String, required: true, trim: true, maxlength: 50 },
        paymentProvider: { type: String, required: true, enum: ["stripe"] },
        paymentIntentId: { type: String, required: true, trim: true, maxlength: 200 },
        currency: { type: String, required: true, enum: ["SEK"], default: "SEK" },
        // This is the incremental refund amount for this event, not the cumulative total.
        amountRefundedOre: { type: Number, required: true, min: 1 },
        cumulativeRefundedOre: { type: Number, required: true, min: 1 },
        originalChargeOre: { type: Number, required: true, min: 1 },
        refundedAt: { type: Date, required: true },
        status: {
            type: String,
            enum: ["awaiting_configuration", "ready", "processing", "synced", "failed", "ignored"],
            default: "awaiting_configuration",
            index: true,
        },
        fortnoxDocumentId: { type: String, default: null, trim: true, maxlength: 200 },
        attempts: { type: Number, default: 0, min: 0 },
        lastAttemptAt: { type: Date, default: null },
        lastError: { type: String, default: "", maxlength: 2000 },
        syncedAt: { type: Date, default: null },
    },
    { timestamps: true }
);

export default mongoose.model("FortnoxEvent", fortnoxEventSchema);
