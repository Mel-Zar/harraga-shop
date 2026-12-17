import test from "node:test";
import assert from "node:assert/strict";
import { enqueuePaidOrderForFortnox, enqueueRefundEventForFortnox } from "../services/fortnoxService.js";

const makeOrder = (overrides = {}) => ({
    _id: "65f000000000000000000001",
    orderNumber: "HARRAGA-TEST-001",
    payment: {
        status: "paid",
        method: "card",
        provider: "stripe",
        paidAt: new Date("2026-01-01T10:00:00.000Z"),
    },
    pricing: {
        subtotal: 799,
        tax: 199.75,
        shipping: 49,
        total: 1047.75,
    },
    items: [{
        productId: "65f000000000000000000002",
        name: "Test Tracksuit",
        price: 799,
        quantity: 1,
    }],
    ...overrides,
});

const makeModels = ({ existingSale = null, refundResult = null } = {}) => {
    const calls = {
        findOne: [],
        create: [],
        findOneAndUpdate: [],
    };

    const FortnoxSyncModel = {
        findOne(filter) {
            calls.findOne.push(filter);
            return {
                session: async () => existingSale,
            };
        },
        async create(drafts, options) {
            calls.create.push({ drafts, options });
            return [{ _id: "sale-outbox-id", ...drafts[0] }];
        },
    };

    const FortnoxEventModel = {
        async findOneAndUpdate(filter, update, options) {
            calls.findOneAndUpdate.push({ filter, update, options });
            return refundResult ?? {
                _id: "refund-outbox-id",
                ...update.$setOnInsert,
            };
        },
    };

    return { FortnoxSyncModel, FortnoxEventModel, calls };
};

test("creates a paid-order snapshot in öre and keeps payment metadata", async () => {
    const models = makeModels();
    const session = { transaction: true };

    const result = await enqueuePaidOrderForFortnox(makeOrder(), session, models);

    assert.equal(result._id, "sale-outbox-id");
    assert.equal(models.calls.create.length, 1);
    const [{ drafts, options }] = models.calls.create;
    assert.equal(options.session, session);
    assert.equal(drafts[0].orderNumber, "HARRAGA-TEST-001");
    assert.equal(drafts[0].currency, "SEK");
    assert.equal(drafts[0].paymentMethod, "card");
    assert.deepEqual(drafts[0].amounts, {
        subtotalOre: 79900,
        taxOre: 19975,
        shippingOre: 4900,
        totalOre: 104775,
    });
    assert.equal(drafts[0].items[0].lineTotalOre, 79900);
});

test("does not enqueue an order that is not paid", async () => {
    const models = makeModels();

    const result = await enqueuePaidOrderForFortnox(
        makeOrder({ payment: { status: "pending" } }),
        null,
        models
    );

    assert.equal(result, null);
    assert.equal(models.calls.create.length, 0);
});

test("returns the existing sale snapshot instead of creating a duplicate", async () => {
    const existing = { _id: "already-queued" };
    const models = makeModels({ existingSale: existing });

    const result = await enqueuePaidOrderForFortnox(makeOrder(), null, models);

    assert.equal(result, existing);
    assert.equal(models.calls.create.length, 0);
});

test("rejects a paid order without an id or without line items", async () => {
    const models = makeModels();

    await assert.rejects(
        enqueuePaidOrderForFortnox({ payment: { status: "paid" } }, null, models),
        /saved order is required/
    );
    await assert.rejects(
        enqueuePaidOrderForFortnox(makeOrder({ items: [] }), null, models),
        /without items/
    );
});

test("rejects invalid quantities and negative monetary values", async () => {
    const models = makeModels();

    await assert.rejects(
        enqueuePaidOrderForFortnox(
            makeOrder({ items: [{ name: "Bad item", price: 10, quantity: 0 }] }),
            null,
            models
        ),
        /Invalid item quantity/
    );

    await assert.rejects(
        enqueuePaidOrderForFortnox(
            makeOrder({ pricing: { subtotal: -1, tax: 0, shipping: 0, total: 0 } }),
            null,
            models
        ),
        /Invalid subtotal amount/
    );
});

test("queues a verified Stripe refund with an event-based idempotency key", async () => {
    const models = makeModels();
    const refundedAt = new Date("2026-01-02T10:00:00.000Z");

    const result = await enqueueRefundEventForFortnox({
        order: makeOrder(),
        stripeEventId: "evt_test_123",
        paymentIntentId: "pi_test_123",
        refundedOre: 25000,
        cumulativeRefundedOre: 25000,
        chargedOre: 104775,
        currency: "SEK",
        refundedAt,
        models,
    });

    assert.equal(result._id, "refund-outbox-id");
    assert.equal(models.calls.findOneAndUpdate.length, 1);
    const [{ filter, update, options }] = models.calls.findOneAndUpdate;
    assert.deepEqual(filter, { idempotencyKey: "stripe:evt_test_123" });
    assert.equal(update.$setOnInsert.amountRefundedOre, 25000);
    assert.equal(update.$setOnInsert.cumulativeRefundedOre, 25000);
    assert.equal(update.$setOnInsert.originalChargeOre, 104775);
    assert.equal(update.$setOnInsert.refundedAt, refundedAt);
    assert.equal(options.upsert, true);
    assert.equal(options.setDefaultsOnInsert, true);
});

test("rejects refunds without verified references, outside SEK, or with invalid amounts", async () => {
    const models = makeModels();
    const base = {
        order: makeOrder(),
        stripeEventId: "evt_test_123",
        paymentIntentId: "pi_test_123",
        refundedOre: 100,
        cumulativeRefundedOre: 100,
        chargedOre: 1000,
        currency: "SEK",
        models,
    };

    await assert.rejects(
        enqueueRefundEventForFortnox({ ...base, stripeEventId: "", models }),
        /references are required/
    );
    await assert.rejects(
        enqueueRefundEventForFortnox({ ...base, currency: "EUR", models }),
        /Only SEK/
    );
    await assert.rejects(
        enqueueRefundEventForFortnox({ ...base, refundedOre: 0, models }),
        /Invalid refund amounts/
    );
    await assert.rejects(
        enqueueRefundEventForFortnox({ ...base, cumulativeRefundedOre: 1100, models }),
        /Invalid refund amounts/
    );
    assert.equal(models.calls.findOneAndUpdate.length, 0);
});

test("refund event persistence uses set-on-insert so webhook retries do not overwrite an event", async () => {
    const existing = { _id: "existing-refund", status: "awaiting_configuration" };
    const models = makeModels({ refundResult: existing });

    const result = await enqueueRefundEventForFortnox({
        order: makeOrder(),
        stripeEventId: "evt_retry_same_id",
        paymentIntentId: "pi_test_123",
        refundedOre: 5000,
        cumulativeRefundedOre: 5000,
        chargedOre: 104775,
        models,
    });

    assert.equal(result, existing);
    const [{ update }] = models.calls.findOneAndUpdate;
    assert.ok(update.$setOnInsert);
    assert.equal(update.$set, undefined);
});
