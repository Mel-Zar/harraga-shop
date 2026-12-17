// Shared currency formatter for all customer-facing and admin order totals.
// Harraga Shop prices are stored and displayed in Swedish kronor (SEK).
export const formatCurrency = (value) => {
    const amount = Number(value);
    const safeAmount = Number.isFinite(amount) ? amount : 0;

    return new Intl.NumberFormat("sv-SE", {
        style: "currency",
        currency: "SEK",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(safeAmount);
};
