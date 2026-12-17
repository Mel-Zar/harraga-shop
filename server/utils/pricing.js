// Harraga Shop pricing: catalog prices and shipping are gross amounts
// that already include 25% VAT. This helper extracts VAT for reporting
// without adding it to the customer-facing amount a second time.
export const calculateInclusivePricing = ({ subtotal, shipping }) => {
    const safeSubtotal = Number(subtotal);
    const safeShipping = Number(shipping);

    if (!Number.isFinite(safeSubtotal) || safeSubtotal < 0) {
        throw new Error("Subtotal must be a valid non-negative amount");
    }
    if (!Number.isFinite(safeShipping) || safeShipping < 0) {
        throw new Error("Shipping must be a valid non-negative amount");
    }

    const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
    const grossTotal = roundMoney(safeSubtotal + safeShipping);

    return {
        subtotal: roundMoney(safeSubtotal),
        shipping: roundMoney(safeShipping),
        tax: roundMoney(grossTotal * 25 / 125),
        total: grossTotal,
    };
};
