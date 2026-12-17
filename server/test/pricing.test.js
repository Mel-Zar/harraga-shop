import test from "node:test";
import assert from "node:assert/strict";
import { calculateInclusivePricing } from "../utils/pricing.js";

test("extracts 25% VAT from inclusive product and shipping prices", () => {
    assert.deepEqual(
        calculateInclusivePricing({ subtotal: 799, shipping: 49 }),
        { subtotal: 799, shipping: 49, tax: 169.6, total: 848 }
    );
});

test("does not add VAT on top of inclusive prices", () => {
    const pricing = calculateInclusivePricing({ subtotal: 799, shipping: 49 });
    assert.equal(pricing.total, 848);
    assert.equal(pricing.subtotal + pricing.shipping, pricing.total);
});

test("handles an empty order", () => {
    assert.deepEqual(
        calculateInclusivePricing({ subtotal: 0, shipping: 0 }),
        { subtotal: 0, shipping: 0, tax: 0, total: 0 }
    );
});

test("rejects invalid or negative amounts", () => {
    assert.throws(() => calculateInclusivePricing({ subtotal: -1, shipping: 49 }));
    assert.throws(() => calculateInclusivePricing({ subtotal: 799, shipping: NaN }));
});
