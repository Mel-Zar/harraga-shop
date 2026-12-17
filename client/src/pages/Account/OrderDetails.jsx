import { formatCurrency } from "../../utils/formatCurrency";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import {
    getMyOrderById,
    createMyReturnRequest,
    downloadReturnLabel,
} from "../../services/orderService";

function OrderDetails() {
    const { id } = useParams();

    const [order, setOrder] =
        useState(null);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState("");

    // =========================
    // RETURN REQUEST STATE
    // =========================
    const [returnSelections, setReturnSelections] =
        useState({});

    const [returnNote, setReturnNote] =
        useState("");

    const [returnSubmitting, setReturnSubmitting] =
        useState(false);

    const [returnError, setReturnError] =
        useState("");

    const [returnSuccess, setReturnSuccess] =
        useState("");

    const [downloadingReturnId, setDownloadingReturnId] =
        useState(null);

    useEffect(() => {
        const fetchOrder =
            async () => {
                try {
                    setLoading(true);
                    setError("");

                    const token =
                        localStorage.getItem(
                            "token"
                        );

                    if (
                        !token ||
                        token === "null" ||
                        token === "undefined"
                    ) {
                        setError(
                            "You must be logged in to view this order."
                        );

                        return;
                    }

                    if (!id) {
                        setError(
                            "Order ID is missing."
                        );

                        return;
                    }

                    // =========================
                    // GET CUSTOMER ORDER
                    // =========================
                    const data =
                        await getMyOrderById(
                            id
                        );

                    if (!data?.order) {
                        throw new Error(
                            "Order not found"
                        );
                    }

                    setOrder(
                        data.order
                    );

                } catch (error) {
                    console.error(
                        "ORDER DETAILS ERROR:",
                        error
                    );

                    setError(
                        error.response
                            ?.data
                            ?.message ||
                        error.message ||
                        "Failed to load order."
                    );

                } finally {
                    setLoading(false);
                }
            };

        fetchOrder();
    }, [id]);

    // =========================
    // FORMAT STATUS
    // =========================
    const formatStatus =
        (status) => {

            if (!status) {
                return "Pending";
            }

            return (
                status
                    .charAt(0)
                    .toUpperCase() +
                status.slice(1)
            );
        };

    // =========================
    // STATUS CLASS
    // =========================
    const getStatusStyle =
        (status) => {

            switch (status) {

                case "pending":
                    return {
                        background:
                            "#fff3cd",
                        color:
                            "#856404",
                        border:
                            "1px solid #ffe69c",
                    };

                case "processing":
                    return {
                        background:
                            "#cff4fc",
                        color:
                            "#055160",
                        border:
                            "1px solid #9eeaf9",
                    };

                case "shipped":
                    return {
                        background:
                            "#cfe2ff",
                        color:
                            "#084298",
                        border:
                            "1px solid #9ec5fe",
                    };

                case "delivered":
                    return {
                        background:
                            "#d1e7dd",
                        color:
                            "#0f5132",
                        border:
                            "1px solid #a3cfbb",
                    };

                case "cancelled":
                    return {
                        background:
                            "#f8d7da",
                        color:
                            "#842029",
                        border:
                            "1px solid #f1aeb5",
                    };

                default:
                    return {
                        background:
                            "#f8f9fa",
                        color:
                            "#212529",
                        border:
                            "1px solid #dee2e6",
                    };
            }
        };

    // =========================
    // PAYMENT STATUS STYLE
    // =========================
    const getPaymentStatusStyle =
        (status) => {

            switch (status) {

                case "paid":
                    return {
                        background:
                            "#d1e7dd",
                        color:
                            "#0f5132",
                        border:
                            "1px solid #a3cfbb",
                    };

                case "failed":
                    return {
                        background:
                            "#f8d7da",
                        color:
                            "#842029",
                        border:
                            "1px solid #f1aeb5",
                    };

                case "refunded":
                    return {
                        background:
                            "#e2e3e5",
                        color:
                            "#41464b",
                        border:
                            "1px solid #d3d6d8",
                    };

                case "pending":
                default:
                    return {
                        background:
                            "#fff3cd",
                        color:
                            "#856404",
                        border:
                            "1px solid #ffe69c",
                    };
            }
        };

    // =========================
    // STATUS HISTORY
    // =========================
    const statusHistory =
        Array.isArray(
            order?.statusHistory
        )
            ? order.statusHistory
            : [];

    // =========================
    // RETURN REQUEST HELPERS
    // =========================
    const getReturnProductId = (item) =>
        String(item?.productId?._id || item?.productId || "");

    const getAlreadyRequestedQuantity = (productId) => {
        return (order?.returnRequests || []).reduce((total, request) => {
            if (["rejected", "cancelled"].includes(request.status)) {
                return total;
            }

            const requestedForProduct = (request.items || []).reduce(
                (sum, returnItem) => {
                    return String(returnItem.productId?._id || returnItem.productId) === productId
                        ? sum + Number(returnItem.quantity || 0)
                        : sum;
                },
                0
            );

            return total + requestedForProduct;
        }, 0);
    };

    const getRemainingReturnQuantity = (item) => {
        const productId = getReturnProductId(item);
        const purchasedQuantity = Number(item?.quantity || 0);

        return Math.max(
            0,
            purchasedQuantity - getAlreadyRequestedQuantity(productId)
        );
    };

    const updateReturnSelection = (productId, updates) => {
        setReturnSelections((previous) => ({
            ...previous,
            [productId]: {
                selected: false,
                quantity: 1,
                reason: "Other",
                ...previous[productId],
                ...updates,
            },
        }));
    };

    const handleReturnSubmit = async (event) => {
        event.preventDefault();
        setReturnError("");
        setReturnSuccess("");

        const selectedItems = (order?.items || [])
            .filter((item) => {
                const productId = getReturnProductId(item);
                return Boolean(returnSelections[productId]?.selected);
            })
            .map((item) => {
                const productId = getReturnProductId(item);
                const selection = returnSelections[productId] || {};

                return {
                    productId,
                    quantity: Number(selection.quantity),
                    reason: selection.reason || "Other",
                };
            });

        if (selectedItems.length === 0) {
            setReturnError("Select at least one product to return.");
            return;
        }

        for (const selectedItem of selectedItems) {
            const orderItem = (order?.items || []).find(
                (item) => getReturnProductId(item) === selectedItem.productId
            );

            if (
                !Number.isInteger(selectedItem.quantity) ||
                selectedItem.quantity < 1 ||
                selectedItem.quantity > getRemainingReturnQuantity(orderItem)
            ) {
                setReturnError("Check the selected return quantities.");
                return;
            }
        }

        try {
            setReturnSubmitting(true);

            const response = await createMyReturnRequest(order._id || id, {
                items: selectedItems,
                note: returnNote,
            });

            if (response?.returnRequest) {
                setOrder((previous) => ({
                    ...previous,
                    returnRequests: [
                        ...(previous.returnRequests || []),
                        response.returnRequest,
                    ],
                }));
            }

            setReturnSelections({});
            setReturnNote("");
            setReturnSuccess(
                response?.message || "Your return request has been submitted."
            );
        } catch (requestError) {
            setReturnError(
                requestError.response?.data?.message ||
                requestError.message ||
                "Could not submit your return request."
            );
        } finally {
            setReturnSubmitting(false);
        }
    };


    // =========================
    // DOWNLOAD RETURN LABEL
    // =========================
    const handleDownloadReturnLabel = async (returnRequest) => {
        try {
            setDownloadingReturnId(returnRequest._id);
            const blob = await downloadReturnLabel(order._id || id, returnRequest._id);
            const fileUrl = window.URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = fileUrl;
            link.download = returnRequest.returnLabel?.originalName || "return-label";
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(fileUrl);
        } catch (downloadError) {
            setReturnError(
                downloadError.response?.data?.message ||
                downloadError.message ||
                "Could not download the return label."
            );
        } finally {
            setDownloadingReturnId(null);
        }
    };

    // =========================
    // LOADING
    // =========================
    if (loading) {
        return (
            <div
                style={{
                    maxWidth: "1000px",
                    margin: "40px auto",
                    padding: "20px",
                }}
            >
                <h1>
                    Order Details
                </h1>

                <div
                    style={{
                        border:
                            "1px solid #ddd",
                        borderRadius:
                            "12px",
                        padding:
                            "30px",
                        background:
                            "#fff",
                    }}
                >
                    <p>
                        Loading order...
                    </p>
                </div>
            </div>
        );
    }

    // =========================
    // ERROR
    // =========================
    if (error) {
        return (
            <div
                style={{
                    maxWidth: "1000px",
                    margin: "40px auto",
                    padding: "20px",
                }}
            >
                <h1>
                    Order Details
                </h1>

                <div
                    style={{
                        border:
                            "1px solid #f1aeb5",
                        background:
                            "#f8d7da",
                        color:
                            "#842029",
                        padding:
                            "30px",
                        borderRadius:
                            "12px",
                    }}
                >
                    <p
                        style={{
                            marginTop:
                                0,
                            marginBottom:
                                "20px",
                        }}
                    >
                        {error}
                    </p>

                    <Link
                        to="/profile/orders"
                    >
                        Back to My Orders
                    </Link>
                </div>
            </div>
        );
    }

    // =========================
    // ORDER NOT FOUND
    // =========================
    if (!order) {
        return (
            <div
                style={{
                    maxWidth: "1000px",
                    margin: "40px auto",
                    padding: "20px",
                }}
            >
                <h1>
                    Order not found
                </h1>

                <Link to="/profile/orders">
                    Back to My Orders
                </Link>
            </div>
        );
    }

    return (
        <div
            style={{
                maxWidth: "1000px",
                margin: "40px auto",
                padding: "20px",
            }}
        >
            {/* =========================
                HEADER
            ========================= */}
            <div
                style={{
                    display: "flex",
                    justifyContent:
                        "space-between",
                    alignItems:
                        "center",
                    gap: "20px",
                    flexWrap:
                        "wrap",
                    marginBottom:
                        "25px",
                }}
            >
                <div>
                    <h1
                        style={{
                            margin:
                                "0 0 10px",
                        }}
                    >
                        Order #
                        {order.orderNumber ||
                            order._id}
                    </h1>

                    <p
                        style={{
                            margin:
                                0,
                            color:
                                "#666",
                        }}
                    >
                        <strong>
                            Date:
                        </strong>{" "}
                        {order.createdAt
                            ? new Date(
                                order.createdAt
                            ).toLocaleString()
                            : "-"}
                    </p>
                </div>

                <Link
                    to="/profile/orders"
                    style={{
                        textDecoration:
                            "none",
                    }}
                >
                    ← Back to My Orders
                </Link>
            </div>

            {/* =========================
                ORDER STATUS CARD
            ========================= */}
            <div
                style={{
                    border:
                        "1px solid #ddd",
                    borderRadius:
                        "12px",
                    padding:
                        "25px",
                    marginBottom:
                        "25px",
                    background:
                        "#fff",
                }}
            >
                <div
                    style={{
                        display:
                            "flex",
                        justifyContent:
                            "space-between",
                        alignItems:
                            "center",
                        gap:
                            "15px",
                        flexWrap:
                            "wrap",
                    }}
                >
                    <div>
                        <h2
                            style={{
                                margin:
                                    "0 0 8px",
                            }}
                        >
                            Order Status
                        </h2>

                        <p
                            style={{
                                margin:
                                    0,
                                color:
                                    "#666",
                            }}
                        >
                            Current status of your order
                        </p>
                    </div>

                    <span
                        style={{
                            ...getStatusStyle(
                                order.status
                            ),
                            display:
                                "inline-block",
                            padding:
                                "8px 14px",
                            borderRadius:
                                "999px",
                            fontWeight:
                                "600",
                            fontSize:
                                "14px",
                        }}
                    >
                        {formatStatus(
                            order.status ||
                            "pending"
                        )}
                    </span>
                </div>
            </div>

            {/* =========================
                STATUS HISTORY
            ========================= */}
            {statusHistory.length > 0 && (
                <>
                    <hr />

                    <h2>
                        Order Progress
                    </h2>

                    <div
                        style={{
                            border:
                                "1px solid #ddd",
                            borderRadius:
                                "12px",
                            padding:
                                "20px",
                            marginBottom:
                                "25px",
                            background:
                                "#fff",
                        }}
                    >
                        {statusHistory.map(
                            (
                                history,
                                index
                            ) => (
                                <div
                                    key={`${history.status}-${history.changedAt}-${index}`}
                                    style={{
                                        display:
                                            "flex",
                                        alignItems:
                                            "flex-start",
                                        gap:
                                            "15px",
                                        padding:
                                            "14px 0",
                                        borderBottom:
                                            index <
                                                statusHistory.length -
                                                1
                                                ? "1px solid #eee"
                                                : "none",
                                    }}
                                >
                                    <div
                                        style={{
                                            width:
                                                "12px",
                                            height:
                                                "12px",
                                            borderRadius:
                                                "50%",
                                            background:
                                                "#222",
                                            marginTop:
                                                "5px",
                                            flexShrink:
                                                0,
                                        }}
                                    />

                                    <div
                                        style={{
                                            flex:
                                                1,
                                        }}
                                    >
                                        <strong>
                                            {formatStatus(
                                                history.status
                                            )}
                                        </strong>

                                        <div
                                            style={{
                                                marginTop:
                                                    "4px",
                                                color:
                                                    "#666",
                                                fontSize:
                                                    "14px",
                                            }}
                                        >
                                            {history.changedAt
                                                ? new Date(
                                                    history.changedAt
                                                ).toLocaleString()
                                                : "-"}
                                        </div>
                                    </div>
                                </div>
                            )
                        )}
                    </div>
                </>
            )}

            {/* =========================
                CUSTOMER INFORMATION
            ========================= */}
            <hr />

            <h2>
                Customer Information
            </h2>

            <div
                style={{
                    border:
                        "1px solid #ddd",
                    borderRadius:
                        "12px",
                    padding:
                        "20px",
                    marginBottom:
                        "25px",
                    background:
                        "#fff",
                }}
            >
                <p>
                    <strong>
                        Name:
                    </strong>{" "}
                    {order.customer?.name ||
                        "-"}
                </p>

                <p>
                    <strong>
                        Email:
                    </strong>{" "}
                    {order.customer?.email ||
                        "-"}
                </p>

                <p>
                    <strong>
                        Phone:
                    </strong>{" "}
                    {order.customer?.phone ||
                        "-"}
                </p>

                <p>
                    <strong>
                        Address:
                    </strong>{" "}
                    {order.customer?.address ||
                        "-"}
                </p>

                {order.customer
                    ?.postalCode && (
                        <p>
                            <strong>
                                Postal Code:
                            </strong>{" "}
                            {
                                order
                                    .customer
                                    .postalCode
                            }
                        </p>
                    )}

                {order.customer?.city && (
                    <p>
                        <strong>
                            City:
                        </strong>{" "}
                        {
                            order
                                .customer
                                .city
                        }
                    </p>
                )}
            </div>

            {/* =========================
                PRODUCTS
            ========================= */}
            <hr />

            <h2>
                Products
            </h2>

            {order.items?.length ? (
                <div
                    style={{
                        display:
                            "flex",
                        flexDirection:
                            "column",
                        gap:
                            "15px",
                    }}
                >
                    {order.items.map(
                        (
                            item,
                            index
                        ) => {

                            const image =
                                item.image ||
                                item.images?.[0] ||
                                "";

                            return (
                                <div
                                    key={`${item.productId}-${index}`}
                                    style={{
                                        border:
                                            "1px solid #ddd",
                                        borderRadius:
                                            "12px",
                                        padding:
                                            "20px",
                                        background:
                                            "#fff",
                                    }}
                                >
                                    <div
                                        style={{
                                            display:
                                                "flex",
                                            gap:
                                                "20px",
                                            alignItems:
                                                "center",
                                            flexWrap:
                                                "wrap",
                                        }}
                                    >
                                        {image && (
                                            <img
                                                src={
                                                    image.startsWith(
                                                        "http"
                                                    )
                                                        ? image
                                                        : `${import.meta.env.VITE_API_URL}${image.startsWith("/")
                                                            ? ""
                                                            : "/"
                                                        }${image}`
                                                }
                                                alt={
                                                    item.name ||
                                                    "Product"
                                                }
                                                style={{
                                                    width:
                                                        "90px",
                                                    height:
                                                        "90px",
                                                    objectFit:
                                                        "cover",
                                                    borderRadius:
                                                        "10px",
                                                    border:
                                                        "1px solid #eee",
                                                }}
                                                onError={(
                                                    e
                                                ) => {
                                                    e.currentTarget.style.display =
                                                        "none";
                                                }}
                                            />
                                        )}

                                        <div
                                            style={{
                                                flex:
                                                    1,
                                                minWidth:
                                                    "220px",
                                            }}
                                        >
                                            <h3
                                                style={{
                                                    margin:
                                                        "0 0 10px",
                                                }}
                                            >
                                                {
                                                    item.name
                                                }
                                            </h3>

                                            <p
                                                style={{
                                                    margin:
                                                        "5px 0",
                                                }}
                                            >
                                                <strong>
                                                    Quantity:
                                                </strong>{" "}
                                                {
                                                    item.quantity
                                                }
                                            </p>

                                            <p
                                                style={{
                                                    margin:
                                                        "5px 0",
                                                }}
                                            >
                                                <strong>
                                                    Price:
                                                </strong>{" "}
                                                {formatCurrency(item.price)}
                                            </p>

                                            <p
                                                style={{
                                                    margin:
                                                        "5px 0",
                                                }}
                                            >
                                                <strong>
                                                    Total:
                                                </strong>{" "}
                                                {formatCurrency(Number(item.price) * Number(item.quantity))}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            );
                        }
                    )}
                </div>
            ) : (
                <p>
                    No products found.
                </p>
            )}

            {/* =========================
                RETURN REQUEST
            ========================= */}
            {order.status === "delivered" && (
                <>
                    <hr />

                    <h2>Request a Return</h2>

                    <div
                        style={{
                            border: "1px solid #ddd",
                            borderRadius: "12px",
                            padding: "20px",
                            background: "#fff",
                            marginBottom: "25px",
                        }}
                    >
                        <p style={{ color: "#666", marginTop: 0 }}>
                            Select the products and quantities you want to return.
                            Each product can only be returned up to the remaining quantity.
                        </p>

                        {returnError && (
                            <div
                                role="alert"
                                style={{
                                    padding: "12px",
                                    marginBottom: "15px",
                                    borderRadius: "8px",
                                    background: "#f8d7da",
                                    color: "#842029",
                                }}
                            >
                                {returnError}
                            </div>
                        )}

                        {returnSuccess && (
                            <div
                                role="status"
                                style={{
                                    padding: "12px",
                                    marginBottom: "15px",
                                    borderRadius: "8px",
                                    background: "#d1e7dd",
                                    color: "#0f5132",
                                }}
                            >
                                {returnSuccess}
                            </div>
                        )}

                        {(order.items || []).map((item, index) => {
                            const productId = getReturnProductId(item);
                            const remainingQuantity = getRemainingReturnQuantity(item);
                            const selection = returnSelections[productId] || {
                                selected: false,
                                quantity: 1,
                                reason: "Other",
                            };

                            return (
                                <div
                                    key={`return-${productId}-${index}`}
                                    style={{
                                        padding: "15px 0",
                                        borderBottom: "1px solid #eee",
                                    }}
                                >
                                    <label
                                        style={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "10px",
                                            fontWeight: "600",
                                        }}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={Boolean(selection.selected)}
                                            disabled={remainingQuantity < 1 || returnSubmitting}
                                            onChange={(event) =>
                                                updateReturnSelection(productId, {
                                                    selected: event.target.checked,
                                                })
                                            }
                                        />
                                        <span>{item.name || "Product"}</span>
                                    </label>

                                    <p style={{ margin: "8px 0", color: "#666", fontSize: "14px" }}>
                                        Purchased: {item.quantity} · Remaining eligible for return: {remainingQuantity}
                                    </p>

                                    {selection.selected && remainingQuantity > 0 && (
                                        <div
                                            style={{
                                                display: "flex",
                                                flexWrap: "wrap",
                                                gap: "15px",
                                                alignItems: "center",
                                                marginTop: "10px",
                                            }}
                                        >
                                            <label>
                                                Quantity: {" "}
                                                <input
                                                    type="number"
                                                    min="1"
                                                    max={remainingQuantity}
                                                    step="1"
                                                    value={selection.quantity}
                                                    disabled={returnSubmitting}
                                                    onChange={(event) =>
                                                        updateReturnSelection(productId, {
                                                            quantity: event.target.value,
                                                        })
                                                    }
                                                    style={{ width: "75px", padding: "6px" }}
                                                />
                                            </label>

                                            <label>
                                                Reason: {" "}
                                                <select
                                                    value={selection.reason}
                                                    disabled={returnSubmitting}
                                                    onChange={(event) =>
                                                        updateReturnSelection(productId, {
                                                            reason: event.target.value,
                                                        })
                                                    }
                                                    style={{ padding: "7px" }}
                                                >
                                                    <option value="Other">Other</option>
                                                    <option value="Changed my mind">Changed my mind</option>
                                                    <option value="Wrong item">Wrong item</option>
                                                    <option value="Damaged or defective">Damaged or defective</option>
                                                    <option value="Not as described">Not as described</option>
                                                    <option value="Too small">Too small</option>
                                                    <option value="Too large">Too large</option>
                                                </select>
                                            </label>
                                        </div>
                                    )}

                                    {remainingQuantity < 1 && (
                                        <p style={{ color: "#666", fontSize: "14px", marginBottom: 0 }}>
                                            No additional quantity is available to return for this product.
                                        </p>
                                    )}
                                </div>
                            );
                        })}

                        <form onSubmit={handleReturnSubmit}>
                            <div style={{ marginTop: "18px" }}>
                                <label
                                    htmlFor="return-note"
                                    style={{ display: "block", fontWeight: "600", marginBottom: "8px" }}
                                >
                                    Additional information (optional)
                                </label>
                                <textarea
                                    id="return-note"
                                    value={returnNote}
                                    onChange={(event) => setReturnNote(event.target.value)}
                                    maxLength={2000}
                                    rows={4}
                                    disabled={returnSubmitting}
                                    style={{
                                        width: "100%",
                                        boxSizing: "border-box",
                                        padding: "10px",
                                        border: "1px solid #ccc",
                                        borderRadius: "8px",
                                        resize: "vertical",
                                    }}
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={returnSubmitting || !(order.items || []).some((item) => getRemainingReturnQuantity(item) > 0)}
                                style={{
                                    marginTop: "15px",
                                    padding: "11px 18px",
                                    border: "none",
                                    borderRadius: "8px",
                                    background: returnSubmitting ? "#888" : "#222",
                                    color: "#fff",
                                    cursor: returnSubmitting ? "not-allowed" : "pointer",
                                }}
                            >
                                {returnSubmitting ? "Submitting..." : "Submit return request"}
                            </button>
                        </form>
                    </div>
                </>
            )}


            {/* =========================
                RETURN REQUEST STATUS
            ========================= */}
            {(order.returnRequests || []).length > 0 && (
                <>
                    <hr />
                    <h2>My Return Requests</h2>
                    {(order.returnRequests || []).map((request, index) => (
                        <div
                            key={request._id || `return-${index}`}
                            style={{
                                border: "1px solid #ddd",
                                borderRadius: "12px",
                                padding: "20px",
                                marginBottom: "15px",
                                background: "#fff",
                            }}
                        >
                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    gap: "12px",
                                    flexWrap: "wrap",
                                }}
                            >
                                <h3 style={{ margin: 0 }}>Return #{index + 1}</h3>
                                <strong
                                    style={{
                                        display: "inline-block",
                                        padding: "6px 12px",
                                        borderRadius: "999px",
                                        background: request.status === "rejected" ? "#f8d7da" :
                                            request.status === "refunded" ? "#d1e7dd" : "#e2e8f0",
                                        color: request.status === "rejected" ? "#842029" :
                                            request.status === "refunded" ? "#0f5132" : "#1e293b",
                                    }}
                                >
                                    {formatStatus(request.status)}
                                </strong>
                            </div>

                            <p style={{ color: "#666" }}>
                                Requested: {request.requestedAt
                                    ? new Date(request.requestedAt).toLocaleString()
                                    : "-"}
                            </p>

                            {(request.items || []).map((returnItem, itemIndex) => (
                                <p key={`${returnItem.productId || itemIndex}`}>
                                    {returnItem.name || "Product"} · Quantity: {returnItem.quantity}
                                </p>
                            ))}

                            {request.adminNote && (
                                <p><strong>Message from store:</strong> {request.adminNote}</p>
                            )}

                            {request.returnLabel?.originalName && (
                                <div style={{ marginTop: "12px" }}>
                                    <p>
                                        <strong>Return label:</strong>{" "}
                                        {request.returnLabel.originalName}
                                    </p>
                                    <button
                                        type="button"
                                        disabled={downloadingReturnId === request._id}
                                        onClick={() => handleDownloadReturnLabel(request)}
                                        style={{
                                            padding: "10px 16px",
                                            border: "none",
                                            borderRadius: "8px",
                                            background: "#222",
                                            color: "#fff",
                                            cursor: downloadingReturnId === request._id ? "wait" : "pointer",
                                        }}
                                    >
                                        {downloadingReturnId === request._id
                                            ? "Downloading..."
                                            : "Download return label"}
                                    </button>
                                </div>
                            )}

                            {request.status === "submitted" && (
                                <p style={{ color: "#666" }}>
                                    Your return request is waiting for review.
                                </p>
                            )}
                            {request.status === "approved" && (
                                <p style={{ color: "#666" }}>
                                    Your return has been approved. The return label will be added here.
                                </p>
                            )}
                            {request.status === "label_created" && (
                                <p style={{ color: "#666" }}>
                                    Your return label is ready. Download it and send the parcel back.
                                </p>
                            )}
                            {request.status === "in_transit" && (
                                <p style={{ color: "#666" }}>Your return parcel is on its way.</p>
                            )}
                            {request.status === "received" && (
                                <p style={{ color: "#666" }}>We have received your parcel and will inspect the goods.</p>
                            )}
                            {request.status === "inspected" && (
                                <p style={{ color: "#666" }}>The returned goods have been inspected. Refund processing is next.</p>
                            )}
                            {request.status === "refunded" && (
                                <p style={{ color: "#0f5132" }}>Your return has been refunded.</p>
                            )}
                            {request.status === "rejected" && (
                                <p style={{ color: "#842029" }}>Your return request was rejected.</p>
                            )}
                        </div>
                    ))}
                </>
            )}

            {/* =========================
                PRICING
            ========================= */}
            <hr />

            <h2>
                Pricing
            </h2>

            <div
                style={{
                    border:
                        "1px solid #ddd",
                    borderRadius:
                        "12px",
                    padding:
                        "20px",
                    background:
                        "#fff",
                    marginBottom:
                        "25px",
                }}
            >
                <div
                    style={{
                        display:
                            "flex",
                        justifyContent:
                            "space-between",
                        gap:
                            "20px",
                        padding:
                            "8px 0",
                    }}
                >
                    <span>
                        Subtotal
                    </span>

                    <strong>
                        {formatCurrency(order.pricing?.subtotal ?? 0)}
                    </strong>
                </div>

                <div
                    style={{
                        display:
                            "flex",
                        justifyContent:
                            "space-between",
                        gap:
                            "20px",
                        padding:
                            "8px 0",
                    }}
                >
                    <span>
                        Tax
                    </span>

                    <strong>
                        {formatCurrency(order.pricing?.tax ?? 0)}
                    </strong>
                </div>

                <div
                    style={{
                        display:
                            "flex",
                        justifyContent:
                            "space-between",
                        gap:
                            "20px",
                        padding:
                            "8px 0",
                    }}
                >
                    <span>
                        Shipping
                    </span>

                    <strong>
                        {formatCurrency(order.pricing?.shipping ?? 0)}
                    </strong>
                </div>

                <div
                    style={{
                        display:
                            "flex",
                        justifyContent:
                            "space-between",
                        gap:
                            "20px",
                        padding:
                            "15px 0 0",
                        marginTop:
                            "10px",
                        borderTop:
                            "2px solid #222",
                        fontSize:
                            "20px",
                    }}
                >
                    <strong>
                        Total
                    </strong>

                    <strong>
                        {formatCurrency(order.pricing?.total ?? 0)}
                    </strong>
                </div>
            </div>

            {/* =========================
                PAYMENT
            ========================= */}
            <hr />

            <h2>
                Payment
            </h2>

            <div
                style={{
                    border:
                        "1px solid #ddd",
                    borderRadius:
                        "12px",
                    padding:
                        "20px",
                    background:
                        "#fff",
                    marginBottom:
                        "25px",
                }}
            >
                <p>
                    <strong>
                        Method:
                    </strong>{" "}
                    {order.payment
                        ?.method ===
                        "cod"
                        ? "Cash on Delivery"
                        : order.payment
                            ?.method ||
                        "-"}
                </p>

                <p>
                    <strong>
                        Payment Status:
                    </strong>{" "}

                    <span
                        style={{
                            ...getPaymentStatusStyle(
                                order.payment
                                    ?.status ||
                                "pending"
                            ),
                            display:
                                "inline-block",
                            padding:
                                "5px 10px",
                            borderRadius:
                                "999px",
                            fontWeight:
                                "600",
                            fontSize:
                                "13px",
                        }}
                    >
                        {formatStatus(
                            order.payment
                                ?.status ||
                            "pending"
                        )}
                    </span>
                </p>
            </div>

            {/* =========================
                UPDATED
            ========================= */}
            <hr />

            <p
                style={{
                    color:
                        "#666",
                    fontSize:
                        "14px",
                }}
            >
                <strong>
                    Last Updated:
                </strong>{" "}
                {order.updatedAt
                    ? new Date(
                        order.updatedAt
                    ).toLocaleString()
                    : "-"}
            </p>
        </div>
    );
}

export default OrderDetails;