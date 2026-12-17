
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { formatCurrency } from "../../utils/formatCurrency";
import ProductGallery from "../../components/ProductGallery/ProductGallery";
import {
    getAllReturnRequests,
    reviewReturnRequest,
    uploadReturnLabel,
    updateReturnRequestStatus,
    refundReturnRequest,
    recordManualReturnRefund,
} from "../../services/orderService";

function Returns() {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [notes, setNotes] = useState({});
    const [processingId, setProcessingId] = useState(null);
    const [labelFiles, setLabelFiles] = useState({});
    const [manualRefunds, setManualRefunds] = useState({});

    const fetchReturns = async () => {
        try {
            setLoading(true);

            const data = await getAllReturnRequests();
            setOrders(data.returns || []);
        } catch (error) {
            console.error("GET RETURNS ERROR:", error);

            toast.error(
                error.response?.data?.message ||
                error.message ||
                "Failed to load return requests."
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchReturns();
    }, []);

    const returnRequests = useMemo(() => {
        return orders.flatMap((order) =>
            (order.returnRequests || []).map((request) => ({
                ...request,
                orderId: order._id,
                orderNumber: order.orderNumber || order._id,
                customer: order.customer || {},
                orderCreatedAt: order.createdAt,
                payment: order.payment || {},
            }))
        );
    }, [orders]);

    const filteredReturns = useMemo(() => {
        const value = search.toLowerCase();

        return [...returnRequests]
            .sort(
                (a, b) =>
                    new Date(b.requestedAt || b.orderCreatedAt) -
                    new Date(a.requestedAt || a.orderCreatedAt)
            )
            .filter((request) => {
                return (
                    request.orderNumber?.toLowerCase().includes(value) ||
                    request.customer?.name?.toLowerCase().includes(value) ||
                    request.customer?.email?.toLowerCase().includes(value) ||
                    request.status?.toLowerCase().includes(value) ||
                    request.items?.some((item) =>
                        item.name?.toLowerCase().includes(value)
                    )
                );
            });
    }, [returnRequests, search]);

    const handleReview = async (request, decision) => {
        const requestId = request._id;

        if (request.status !== "submitted") {
            toast.error("Only submitted return requests can be reviewed.");
            return;
        }

        try {
            setProcessingId(requestId);

            const adminNote = notes[requestId] || "";

            await reviewReturnRequest(
                request.orderId,
                requestId,
                decision,
                adminNote
            );

            toast.success(
                decision === "approved"
                    ? "Return request approved."
                    : "Return request rejected."
            );

            await fetchReturns();
        } catch (error) {
            console.error("REVIEW RETURN ERROR:", error);

            toast.error(
                error.response?.data?.message ||
                error.message ||
                "Could not review return request."
            );
        } finally {
            setProcessingId(null);
        }
    };


    const handleLabelUpload = async (request) => {
        const file = labelFiles[request._id];
        if (!file) {
            toast.error("Choose a PDF, JPG, or PNG return label first.");
            return;
        }

        try {
            setProcessingId(request._id);
            await uploadReturnLabel(request.orderId, request._id, file);
            toast.success("Return label uploaded. The customer can download it.");
            setLabelFiles((previous) => {
                const next = { ...previous };
                delete next[request._id];
                return next;
            });
            await fetchReturns();
        } catch (error) {
            toast.error(
                error.response?.data?.message ||
                error.message ||
                "Could not upload the return label."
            );
        } finally {
            setProcessingId(null);
        }
    };

    const handleStatusUpdate = async (request, status) => {
        try {
            setProcessingId(request._id);
            await updateReturnRequestStatus(request.orderId, request._id, status);
            toast.success(`Return status updated: ${formatStatus(status)}.`);
            await fetchReturns();
        } catch (error) {
            toast.error(
                error.response?.data?.message ||
                error.message ||
                "Could not update return status."
            );
        } finally {
            setProcessingId(null);
        }
    };

    const handleRefund = async (request) => {
        if (request.status !== "inspected") {
            toast.error("The returned goods must be inspected before refund.");
            return;
        }

        const confirmed = window.confirm(
            "Issue the Stripe refund for this inspected return? This action sends a real refund request to Stripe."
        );
        if (!confirmed) return;

        try {
            setProcessingId(request._id);
            await refundReturnRequest(request.orderId, request._id);
            toast.success("Refund request sent. The final status is confirmed by Stripe.");
            await fetchReturns();
        } catch (error) {
            toast.error(
                error.response?.data?.message ||
                error.message ||
                "Could not issue the refund."
            );
        } finally {
            setProcessingId(null);
        }
    };

    const handleManualRefund = async (request) => {
        const data = manualRefunds[request._id] || {};
        const amount = Number(data.amount);
        if (!Number.isFinite(amount) || amount <= 0) {
            toast.error("Enter the amount you have already sent to the customer.");
            return;
        }
        if (!data.method) {
            toast.error("Choose how you sent the refund.");
            return;
        }
        const confirmed = window.confirm(
            `Confirm that ${formatCurrency(amount)} has already been sent to the customer via ${data.method.replace("_", " ")}? This only records the payment; it does not transfer money.`
        );
        if (!confirmed) return;
        try {
            setProcessingId(request._id);
            await recordManualReturnRefund(request.orderId, request._id, data);
            toast.success("Manual refund recorded in the order history.");
            await fetchReturns();
        } catch (error) {
            toast.error(error.response?.data?.message || error.message || "Could not record the manual refund.");
        } finally {
            setProcessingId(null);
        }
    };

    const getStatusColor = (status) => {
        switch (status) {
            case "submitted":
                return "#2563eb";
            case "approved":
                return "#16a34a";
            case "rejected":
                return "#dc2626";
            case "refunded":
                return "#16a34a";
            case "received":
                return "#7c3aed";
            case "label_created":
                return "#0d9488";
            case "in_transit":
                return "#2563eb";
            case "inspected":
                return "#7c3aed";
            case "pending_verification":
                return "#f59e0b";
            case "cancelled":
                return "#6b7280";
            default:
                return "#555";
        }
    };

    const formatStatus = (status) => {
        if (!status) return "Unknown";

        return status
            .replaceAll("_", " ")
            .replace(/\b\w/g, (letter) => letter.toUpperCase());
    };

    if (loading) {
        return (
            <div style={{ padding: "30px" }}>
                <h2>Loading return requests...</h2>
            </div>
        );
    }

    return (
        <div
            style={{
                maxWidth: "1200px",
                margin: "0 auto",
                padding: "20px",
            }}
        >
            <h1>Return Requests</h1>

            <div
                style={{
                    display: "flex",
                    gap: "25px",
                    flexWrap: "wrap",
                    marginBottom: "25px",
                }}
            >
                <div>
                    <strong>Total Requests</strong>
                    <br />
                    {returnRequests.length}
                </div>

                <div>
                    <strong>Awaiting Review</strong>
                    <br />
                    {
                        returnRequests.filter(
                            (request) => request.status === "submitted"
                        ).length
                    }
                </div>

                <div>
                    <strong>Approved</strong>
                    <br />
                    {
                        returnRequests.filter(
                            (request) => request.status === "approved"
                        ).length
                    }
                </div>

                <div>
                    <strong>Rejected</strong>
                    <br />
                    {
                        returnRequests.filter(
                            (request) => request.status === "rejected"
                        ).length
                    }
                </div>
            </div>

            <input
                type="text"
                placeholder="Search order, customer, product or status..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                style={{
                    width: "100%",
                    padding: "12px",
                    marginBottom: "20px",
                    borderRadius: "8px",
                    border: "1px solid #ddd",
                    fontSize: "15px",
                    boxSizing: "border-box",
                }}
            />

            {filteredReturns.length === 0 ? (
                <p>No return requests found.</p>
            ) : (
                filteredReturns.map((request) => (
                    <div
                        key={`${request.orderId}-${request._id}`}
                        style={{
                            border: "1px solid #ddd",
                            borderRadius: "10px",
                            padding: "20px",
                            marginBottom: "20px",
                            background: "#fff",
                            color: "#222",
                        }}
                    >
                        <div
                            style={{
                                display: "flex",
                                justifyContent: "space-between",
                                gap: "15px",
                                flexWrap: "wrap",
                            }}
                        >
                            <h2 style={{ marginTop: 0 }}>
                                Order #{request.orderNumber}
                            </h2>

                            <strong
                                style={{
                                    color: getStatusColor(request.status),
                                }}
                            >
                                {formatStatus(request.status)}
                            </strong>
                        </div>

                        <p>
                            <strong>Customer:</strong>{" "}
                            {request.customer?.name || "Guest customer"}
                        </p>

                        <p>
                            <strong>Email:</strong>{" "}
                            {request.customer?.email || "-"}
                        </p>

                        <p>
                            <strong>Requested:</strong>{" "}
                            {request.requestedAt
                                ? new Date(request.requestedAt).toLocaleString()
                                : "-"}
                        </p>

                        <h3>Returned Products</h3>

                        {(request.items || []).map((item, index) => (
                            <div
                                key={`${item.productId || item.name}-${index}`}
                                style={{
                                    display: "flex",
                                    gap: "15px",
                                    alignItems: "center",
                                    borderTop: "1px solid #eee",
                                    padding: "12px 0",
                                }}
                            >
                                <div
                                    style={{
                                        width: "65px",
                                        height: "65px",
                                        flex: "0 0 65px",
                                        overflow: "hidden",
                                        borderRadius: "6px",
                                    }}
                                >
                                    <ProductGallery
                                        images={item.image ? [item.image] : []}
                                        productName={item.name || "Product"}
                                        imageStyle={{
                                            width: "65px",
                                            height: "65px",
                                            minHeight: "65px",
                                            maxHeight: "65px",
                                            objectFit: "contain",
                                            borderRadius: "6px",
                                        }}
                                    />
                                </div>

                                <div>
                                    <strong>{item.name}</strong>
                                    <p style={{ margin: "5px 0" }}>
                                        Quantity: {item.quantity}
                                    </p>
                                    <p style={{ margin: "5px 0" }}>
                                        Unit price: {formatCurrency(item.unitPrice)}
                                    </p>
                                    <p style={{ margin: "5px 0" }}>
                                        Reason: {item.reason || "-"}
                                    </p>
                                </div>
                            </div>
                        ))}

                        <p>
                            <strong>Customer note:</strong>{" "}
                            {request.note || "-"}
                        </p>

                        {request.adminNote && (
                            <p>
                                <strong>Admin note:</strong>{" "}
                                {request.adminNote}
                            </p>
                        )}


                        <div
                            style={{
                                marginTop: "18px",
                                paddingTop: "15px",
                                borderTop: "1px solid #eee",
                            }}
                        >
                            <h3 style={{ marginTop: 0 }}>Return shipping and inspection</h3>

                            {request.returnLabel?.originalName && (
                                <p>
                                    <strong>Return label:</strong>{" "}
                                    {request.returnLabel.originalName}
                                    {request.returnLabel.uploadedAt
                                        ? ` · Uploaded ${new Date(request.returnLabel.uploadedAt).toLocaleString()}`
                                        : ""}
                                </p>
                            )}

                            {["approved", "label_created"].includes(request.status) && (
                                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
                                    <input
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                                        disabled={processingId === request._id}
                                        onChange={(event) =>
                                            setLabelFiles((previous) => ({
                                                ...previous,
                                                [request._id]: event.target.files?.[0] || null,
                                            }))
                                        }
                                    />
                                    <button
                                        type="button"
                                        disabled={processingId === request._id || !labelFiles[request._id]}
                                        onClick={() => handleLabelUpload(request)}
                                        style={{
                                            padding: "9px 14px",
                                            border: "none",
                                            borderRadius: "6px",
                                            background: "#0f766e",
                                            color: "#fff",
                                            cursor: "pointer",
                                        }}
                                    >
                                        {processingId === request._id ? "Processing..." : "Upload return label"}
                                    </button>
                                </div>
                            )}

                            {request.status === "label_created" && (
                                <button
                                    type="button"
                                    disabled={processingId === request._id}
                                    onClick={() => handleStatusUpdate(request, "in_transit")}
                                    style={{ marginTop: "12px", padding: "9px 14px" }}
                                >
                                    Mark as sent by customer
                                </button>
                            )}

                            {request.status === "in_transit" && (
                                <button
                                    type="button"
                                    disabled={processingId === request._id}
                                    onClick={() => handleStatusUpdate(request, "received")}
                                    style={{ marginTop: "12px", padding: "9px 14px" }}
                                >
                                    Mark parcel as received
                                </button>
                            )}

                            {request.status === "received" && (
                                <button
                                    type="button"
                                    disabled={processingId === request._id}
                                    onClick={() => handleStatusUpdate(request, "inspected")}
                                    style={{ marginTop: "12px", padding: "9px 14px" }}
                                >
                                    Mark goods as inspected
                                </button>
                            )}

                            {request.status === "inspected" && request.payment?.provider === "stripe" && (
                                <button
                                    type="button"
                                    disabled={processingId === request._id}
                                    onClick={() => handleRefund(request)}
                                    style={{
                                        marginTop: "12px",
                                        padding: "10px 16px",
                                        border: "none",
                                        borderRadius: "6px",
                                        background: "#b91c1c",
                                        color: "#fff",
                                        cursor: "pointer",
                                    }}
                                >
                                    {processingId === request._id ? "Processing..." : "Issue Stripe refund"}
                                </button>
                            )}

                            {request.status === "inspected" && request.payment?.provider !== "stripe" && (
                                <div style={{ marginTop: "14px", padding: "14px", background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: "8px" }}>
                                    <strong>Record a manual refund</strong>
                                    <p style={{ margin: "6px 0 12px", color: "#7c2d12" }}>
                                        First send the money using Swish or bank transfer. Then record it here. This form does not transfer money.
                                    </p>
                                    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                                        <select
                                            aria-label="Manual refund method"
                                            value={manualRefunds[request._id]?.method || ""}
                                            onChange={(event) => setManualRefunds((previous) => ({ ...previous, [request._id]: { ...previous[request._id], method: event.target.value } }))}
                                            style={{ padding: "9px", border: "1px solid #ddd", borderRadius: "6px" }}
                                        >
                                            <option value="">Choose method</option>
                                            <option value="swish">Swish</option>
                                            <option value="bank_transfer">Bank transfer</option>
                                        </select>
                                        <input
                                            type="number" min="0.01" step="0.01" inputMode="decimal"
                                            aria-label="Refund amount in SEK"
                                            placeholder="Amount (SEK)"
                                            value={manualRefunds[request._id]?.amount || ""}
                                            onChange={(event) => setManualRefunds((previous) => ({ ...previous, [request._id]: { ...previous[request._id], amount: event.target.value } }))}
                                            style={{ padding: "9px", width: "145px", border: "1px solid #ddd", borderRadius: "6px" }}
                                        />
                                        <input
                                            type="text" maxLength={200}
                                            aria-label="Transaction reference"
                                            placeholder="Transaction reference (optional)"
                                            value={manualRefunds[request._id]?.reference || ""}
                                            onChange={(event) => setManualRefunds((previous) => ({ ...previous, [request._id]: { ...previous[request._id], reference: event.target.value } }))}
                                            style={{ padding: "9px", minWidth: "210px", flex: "1", border: "1px solid #ddd", borderRadius: "6px" }}
                                        />
                                    </div>
                                    <button
                                        type="button" disabled={processingId === request._id}
                                        onClick={() => handleManualRefund(request)}
                                        style={{ marginTop: "10px", padding: "10px 14px", border: "none", borderRadius: "6px", background: "#9a3412", color: "#fff", cursor: "pointer" }}
                                    >
                                        {processingId === request._id ? "Saving..." : "Confirm money was sent & record refund"}
                                    </button>
                                </div>
                            )}

                            {(request.payment?.refundHistory || []).filter((entry) => String(entry.returnId) === String(request._id)).length > 0 && (
                                <div style={{ marginTop: "12px" }}>
                                    <strong>Refund history</strong>
                                    {(request.payment.refundHistory || []).filter((entry) => String(entry.returnId) === String(request._id)).map((entry, index) => (
                                        <p key={`${entry._id || entry.createdAt}-${index}`} style={{ margin: "5px 0", color: "#555" }}>
                                            {formatCurrency(entry.amount)} · {entry.method} · {entry.status} · {entry.createdAt ? new Date(entry.createdAt).toLocaleString() : ""}{entry.reference ? ` · Ref: ${entry.reference}` : ""}
                                        </p>
                                    ))}
                                </div>
                            )}

                            {["refunded", "rejected", "cancelled"].includes(request.status) && (
                                <p style={{ color: "#666" }}>No further return actions are available.</p>
                            )}
                        </div>

                        {request.status === "submitted" && (
                            <div
                                style={{
                                    marginTop: "20px",
                                    borderTop: "1px solid #eee",
                                    paddingTop: "15px",
                                }}
                            >
                                <label
                                    htmlFor={`admin-note-${request._id}`}
                                    style={{
                                        display: "block",
                                        fontWeight: "bold",
                                        marginBottom: "8px",
                                    }}
                                >
                                    Admin comment
                                </label>

                                <textarea
                                    id={`admin-note-${request._id}`}
                                    value={notes[request._id] || ""}
                                    onChange={(event) =>
                                        setNotes((previous) => ({
                                            ...previous,
                                            [request._id]: event.target.value,
                                        }))
                                    }
                                    rows={3}
                                    maxLength={2000}
                                    placeholder="Write an optional comment..."
                                    style={{
                                        width: "100%",
                                        padding: "10px",
                                        border: "1px solid #ddd",
                                        borderRadius: "8px",
                                        boxSizing: "border-box",
                                        resize: "vertical",
                                    }}
                                />

                                <div
                                    style={{
                                        display: "flex",
                                        gap: "10px",
                                        marginTop: "12px",
                                        flexWrap: "wrap",
                                    }}
                                >
                                    <button
                                        type="button"
                                        disabled={processingId === request._id}
                                        onClick={() =>
                                            handleReview(request, "approved")
                                        }
                                        style={{
                                            padding: "10px 18px",
                                            border: "none",
                                            borderRadius: "6px",
                                            background: "#16a34a",
                                            color: "#fff",
                                            cursor: "pointer",
                                        }}
                                    >
                                        {processingId === request._id
                                            ? "Processing..."
                                            : "Approve"}
                                    </button>

                                    <button
                                        type="button"
                                        disabled={processingId === request._id}
                                        onClick={() =>
                                            handleReview(request, "rejected")
                                        }
                                        style={{
                                            padding: "10px 18px",
                                            border: "none",
                                            borderRadius: "6px",
                                            background: "#dc2626",
                                            color: "#fff",
                                            cursor: "pointer",
                                        }}
                                    >
                                        {processingId === request._id
                                            ? "Processing..."
                                            : "Reject"}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                ))
            )}
        </div>
    );
}

export default Returns;
