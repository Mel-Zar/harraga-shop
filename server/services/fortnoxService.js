import FortnoxSync from "../models/FortnoxSync.js";
import FortnoxEvent from "../models/FortnoxEvent.js";

const toOre = (value, label) => {
    const amount = Number(value);

    if (!Number.isFinite(amount) || amount < 0) {
        throw new Error(`Invalid ${label} amount for Fortnox export draft.`);
    }

    return Math.round((amount + Number.EPSILON) * 100);
};

/**
 * Creates a durable sales snapshot when an order is confirmed as paid.
 *
 * Intentionally does not call Fortnox yet. A real Fortnox company connection,
 * account/VAT mappings and approved bookkeeping rules are required before
 * creating live vouchers or invoices.
 */
export const enqueuePaidOrderForFortnox = async (order, session, models = {}) => {
    // Optional model injection is used only by isolated automated tests.
    const FortnoxSyncModel = models.FortnoxSyncModel || FortnoxSync;
    if (!order?._id) {
        throw new Error("A saved order is required for Fortnox preparation.");
    }

    if (order.payment?.status !== "paid") {
        return null;
    }

    const existing = await FortnoxSyncModel.findOne({ orderId: order._id }).session(session);

    if (existing) {
        return existing;
    }

    const pricing = order.pricing || {};
    const items = Array.isArray(order.items) ? order.items : [];

    if (items.length === 0) {
        throw new Error("A paid order without items cannot be prepared for Fortnox.");
    }

    const snapshotItems = items.map((item) => {
        const quantity = Number(item.quantity);

        if (!Number.isInteger(quantity) || quantity < 1) {
            throw new Error("Invalid item quantity in Fortnox export draft.");
        }

        const unitPriceOre = toOre(item.price, "item");

        return {
            productId: item.productId || null,
            name: String(item.name || "Product").trim().slice(0, 200),
            unitPriceOre,
            quantity,
            lineTotalOre: unitPriceOre * quantity,
        };
    });

    const draft = {
        orderId: order._id,
        orderNumber: String(order.orderNumber || "").trim(),
        status: "awaiting_configuration",
        currency: "SEK",
        paymentMethod: String(order.payment?.method || "unknown"),
        paymentProvider: String(order.payment?.provider || ""),
        paidAt: order.payment?.paidAt || new Date(),
        amounts: {
            subtotalOre: toOre(pricing.subtotal, "subtotal"),
            taxOre: toOre(pricing.tax || 0, "tax"),
            shippingOre: toOre(pricing.shipping || 0, "shipping"),
            totalOre: toOre(pricing.total, "total"),
        },
        items: snapshotItems,
    };

    const [created] = await FortnoxSyncModel.create([draft], { session });
    return created;
};


/**
 * Adds a verified Stripe refund to a separate, idempotent accounting outbox.
 * This deliberately does not call Fortnox until company authorization and
 * bookkeeping mappings have been configured and tested.
 */
export const enqueueRefundEventForFortnox = async ({
    order,
    stripeEventId,
    paymentIntentId,
    refundedOre,
    cumulativeRefundedOre = refundedOre,
    chargedOre,
    currency = "SEK",
    refundedAt = new Date(),
    models = {},
}) => {
    // Optional model injection is used only by isolated automated tests.
    const FortnoxEventModel = models.FortnoxEventModel || FortnoxEvent;
    if (!order?._id || !stripeEventId || !paymentIntentId) {
        throw new Error("Order and verified Stripe refund references are required.");
    }

    if (currency !== "SEK") {
        throw new Error("Only SEK refunds can be prepared for Fortnox.");
    }

    if (
        !Number.isSafeInteger(refundedOre) ||
        !Number.isSafeInteger(chargedOre) ||
        refundedOre <= 0 ||
        !Number.isSafeInteger(cumulativeRefundedOre) ||
        cumulativeRefundedOre < refundedOre ||
        chargedOre <= 0 ||
        cumulativeRefundedOre > chargedOre
    ) {
        throw new Error("Invalid refund amounts for Fortnox preparation.");
    }

    const idempotencyKey = `stripe:${stripeEventId}`;
    const event = await FortnoxEventModel.findOneAndUpdate(
        { idempotencyKey },
        {
            $setOnInsert: {
                idempotencyKey,
                eventType: "refund",
                orderId: order._id,
                orderNumber: String(order.orderNumber || "").trim(),
                paymentProvider: "stripe",
                paymentIntentId,
                currency,
                amountRefundedOre: refundedOre,
                cumulativeRefundedOre,
                originalChargeOre: chargedOre,
                refundedAt,
                status: "awaiting_configuration",
            },
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    return event;
};
