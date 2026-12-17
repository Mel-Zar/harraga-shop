import axios from "axios";

const API_URL =
    `${import.meta.env.VITE_API_URL}/orders`;

console.log(
    "🚀 ORDER API:",
    API_URL
);

// =========================
// 🔐 GET AUTH HEADERS
// =========================
const getAuthHeaders = () => {

    const token =
        localStorage.getItem(
            "token"
        );

    const headers = {};

    if (
        token &&
        token !== "null" &&
        token !== "undefined"
    ) {

        headers.Authorization =
            `Bearer ${token}`;

    }

    return headers;
};

// =========================
// 📦 CREATE ORDER
// =========================
export const createOrder = async (
    orderData
) => {

    try {

        const token =
            localStorage.getItem(
                "token"
            );

        // =========================
        // VALIDATE ORDER DATA
        // =========================
        if (!orderData) {

            throw new Error(
                "Order data is required"
            );

        }

        // =========================
        // CLEAN PAYLOAD
        // =========================
        const payload = {

            ...orderData,

            items:
                Array.isArray(
                    orderData.items
                )
                    ? orderData.items.map(
                        (item) => ({
                            productId:
                                item.productId,

                            name:
                                item.name,

                            price:
                                Number(
                                    item.price
                                ) || 0,

                            quantity:
                                Number(
                                    item.quantity
                                ) || 1,

                            image:
                                item.image ||
                                item.images?.[0] ||
                                "",
                        })
                    )
                    : [],

            customer: {

                name:
                    orderData.customer
                        ?.name || "",

                email:
                    orderData.customer
                        ?.email || "",

                address:
                    orderData.customer
                        ?.address || "",

                phone:
                    orderData.customer
                        ?.phone || "",

                city:
                    orderData.customer
                        ?.city || "",

                postalCode:
                    orderData.customer
                        ?.postalCode || "",

            },

        };

        // =========================
        // AUTH HEADERS
        // =========================
        const headers = {};

        if (
            token &&
            token !== "null" &&
            token !== "undefined"
        ) {

            headers.Authorization =
                `Bearer ${token}`;

        }

        // =========================
        // CREATE REQUEST
        // =========================
        const response =
            await axios.post(
                API_URL,
                payload,
                {
                    withCredentials:
                        true,

                    headers,
                }
            );

        return response.data;

    } catch (error) {

        console.error(
            "❌ CREATE ORDER ERROR:",
            error.response?.data ||
            error.message
        );

        throw error;
    }
};

// =========================
// 💳 CREATE PAYMENT
// =========================
export const createPayment =
    async (
        id,
        paymentMethod
    ) => {

        try {

            if (!id) {

                throw new Error(
                    "Order ID is required"
                );

            }

            if (!paymentMethod) {

                throw new Error(
                    "Payment method is required"
                );

            }

            const response =
                await axios.post(
                    `${API_URL}/${id}/payment`,
                    {
                        paymentMethod,
                    },
                    {
                        withCredentials:
                            true,

                        headers:
                            getAuthHeaders(),
                    }
                );

            return response.data;

        } catch (error) {

            console.error(
                "❌ CREATE PAYMENT ERROR:",
                error.response?.data ||
                error.message
            );

            throw error;
        }
    };

// =========================
// 💳 GET PAYMENT STATUS
// =========================
export const getPaymentStatus =
    async (id) => {

        try {

            if (!id) {

                throw new Error(
                    "Order ID is required"
                );

            }

            const response =
                await axios.get(
                    `${API_URL}/${id}/payment-status`,
                    {
                        withCredentials:
                            true,

                        headers:
                            getAuthHeaders(),
                    }
                );

            return response.data;

        } catch (error) {

            console.error(
                "❌ GET PAYMENT STATUS ERROR:",
                error.response?.data ||
                error.message
            );

            throw error;
        }
    };

// =========================
// 📦 GET ALL ORDERS
// ADMIN ONLY
// =========================
export const getAllOrders =
    async () => {

        try {

            const response =
                await axios.get(
                    API_URL,
                    {
                        withCredentials:
                            true,

                        headers:
                            getAuthHeaders(),
                    }
                );

            return response.data;

        } catch (error) {

            console.error(
                "❌ GET ALL ORDERS ERROR:",
                error.response?.data ||
                error.message
            );

            throw error;
        }
    };

// =========================
// 📦 GET CUSTOMER ORDERS
// CUSTOMER ONLY
// =========================
export const getMyOrders =
    async () => {

        try {

            const response =
                await axios.get(
                    `${API_URL}/my-orders`,
                    {
                        withCredentials:
                            true,

                        headers:
                            getAuthHeaders(),
                    }
                );

            return response.data;

        } catch (error) {

            console.error(
                "❌ GET MY ORDERS ERROR:",
                error.response?.data ||
                error.message
            );

            throw error;
        }
    };

// =========================
// 📦 GET CUSTOMER SINGLE ORDER
// CUSTOMER ONLY
// =========================
export const getMyOrderById =
    async (id) => {

        try {

            if (!id) {

                throw new Error(
                    "Order ID is required"
                );

            }

            const response =
                await axios.get(
                    `${API_URL}/my-orders/${id}`,
                    {
                        withCredentials:
                            true,

                        headers:
                            getAuthHeaders(),
                    }
                );

            return response.data;

        } catch (error) {

            console.error(
                "❌ GET MY ORDER ERROR:",
                error.response?.data ||
                error.message
            );

            throw error;
        }
    };

// =========================
// 📦 CANCEL MY ORDER
// CUSTOMER ONLY
// =========================
export const cancelMyOrder =
    async (id) => {

        try {

            if (!id) {

                throw new Error(
                    "Order ID is required"
                );

            }

            const response =
                await axios.patch(
                    `${API_URL}/my-orders/${id}/cancel`,
                    {},
                    {
                        withCredentials:
                            true,

                        headers:
                            getAuthHeaders(),
                    }
                );

            return response.data;

        } catch (error) {

            console.error(
                "❌ CANCEL MY ORDER ERROR:",
                error.response?.data ||
                error.message
            );

            throw error;
        }
    };

// =========================
// 📦 GET SINGLE ORDER
// ADMIN ONLY
// =========================
export const getOrderById =
    async (id) => {

        try {

            if (!id) {

                throw new Error(
                    "Order ID is required"
                );

            }

            const response =
                await axios.get(
                    `${API_URL}/${id}`,
                    {
                        withCredentials:
                            true,

                        headers:
                            getAuthHeaders(),
                    }
                );

            return response.data;

        } catch (error) {

            console.error(
                "❌ GET ORDER ERROR:",
                error.response?.data ||
                error.message
            );

            throw error;
        }
    };

// =========================
// 📦 UPDATE ORDER STATUS
// ADMIN ONLY
// =========================
export const updateOrderStatus =
    async (
        id,
        status
    ) => {

        try {

            if (!id) {

                throw new Error(
                    "Order ID is required"
                );

            }

            if (!status) {

                throw new Error(
                    "Order status is required"
                );

            }

            const allowedStatuses = [
                "pending",
                "processing",
                "shipped",
                "delivered",
                "cancelled",
            ];

            if (
                !allowedStatuses.includes(
                    status
                )
            ) {

                throw new Error(
                    "Invalid order status"
                );

            }

            const response =
                await axios.patch(
                    `${API_URL}/${id}/status`,
                    {
                        status,
                    },
                    {
                        withCredentials:
                            true,

                        headers:
                            getAuthHeaders(),
                    }
                );

            return response.data;

        } catch (error) {

            console.error(
                "❌ UPDATE ORDER STATUS ERROR:",
                error.response?.data ||
                error.message
            );

            throw error;
        }
    };


// =====================================================
// ↩️ RETURNS & REFUNDS
// =====================================================

// -----------------------------------------------------
// CUSTOMER: CREATE RETURN REQUEST
// POST /orders/:id/returns
// -----------------------------------------------------
export const createMyReturnRequest = async (
    orderId,
    returnData
) => {
    if (!orderId) {
        throw new Error("Order ID is required");
    }

    if (!returnData || !Array.isArray(returnData.items)) {
        throw new Error("Return items are required");
    }

    try {
        const response = await axios.post(
            `${API_URL}/${orderId}/returns`,
            {
                items: returnData.items,
                note: returnData.note || "",
            },
            {
                withCredentials: true,
                headers: getAuthHeaders(),
            }
        );

        return response.data;
    } catch (error) {
        console.error(
            "CREATE RETURN REQUEST ERROR:",
            error.response?.data || error.message
        );

        throw error;
    }
};


// -----------------------------------------------------
// GUEST: CREATE RETURN REQUEST
// POST /orders/guest-returns
// -----------------------------------------------------
export const createGuestReturnRequest = async (
    returnData
) => {
    if (!returnData?.orderNumber) {
        throw new Error("Order number is required");
    }

    if (!returnData?.email) {
        throw new Error("Email is required");
    }

    if (!Array.isArray(returnData.items) || returnData.items.length === 0) {
        throw new Error("At least one return item is required");
    }

    try {
        const response = await axios.post(
            `${API_URL}/guest-returns`,
            {
                orderNumber: returnData.orderNumber,
                email: returnData.email,
                items: returnData.items,
                note: returnData.note || "",
            },
            {
                withCredentials: true,
            }
        );

        return response.data;
    } catch (error) {
        console.error(
            "CREATE GUEST RETURN ERROR:",
            error.response?.data || error.message
        );

        throw error;
    }
};


// -----------------------------------------------------
// GUEST: VERIFY RETURN REQUEST
// GET /orders/returns/verify/:token
// -----------------------------------------------------
export const verifyGuestReturnRequest = async (token) => {
    if (!token) {
        throw new Error("Verification token is required");
    }

    try {
        const response = await axios.get(
            `${API_URL}/returns/verify/${encodeURIComponent(token)}`,
            {
                withCredentials: true,
            }
        );

        return response.data;
    } catch (error) {
        console.error(
            "VERIFY GUEST RETURN ERROR:",
            error.response?.data || error.message
        );

        throw error;
    }
};


// -----------------------------------------------------
// CUSTOMER: GET MY RETURN REQUESTS
// GET /orders/my-orders/returns
// -----------------------------------------------------
export const getMyReturnRequests = async () => {
    try {
        const response = await axios.get(
            `${API_URL}/my-orders/returns`,
            {
                withCredentials: true,
                headers: getAuthHeaders(),
            }
        );

        return response.data;
    } catch (error) {
        console.error(
            "GET MY RETURNS ERROR:",
            error.response?.data || error.message
        );

        throw error;
    }
};


// -----------------------------------------------------
// ADMIN: GET ALL RETURN REQUESTS
// GET /orders/returns
// -----------------------------------------------------
export const getAllReturnRequests = async () => {
    try {
        const response = await axios.get(
            `${API_URL}/returns`,
            {
                withCredentials: true,
                headers: getAuthHeaders(),
            }
        );

        return response.data;
    } catch (error) {
        console.error(
            "GET ALL RETURNS ERROR:",
            error.response?.data || error.message
        );

        throw error;
    }
};


// -----------------------------------------------------
// ADMIN: APPROVE OR REJECT RETURN REQUEST
// PATCH /orders/:id/returns/:returnId/review
// -----------------------------------------------------
export const reviewReturnRequest = async (
    orderId,
    returnId,
    decision,
    adminNote = ""
) => {
    if (!orderId || !returnId) {
        throw new Error("Order ID and return ID are required");
    }

    if (!["approved", "rejected"].includes(decision)) {
        throw new Error("Decision must be approved or rejected");
    }

    try {
        const response = await axios.patch(
            `${API_URL}/${orderId}/returns/${returnId}/review`,
            {
                decision,
                adminNote,
            },
            {
                withCredentials: true,
                headers: getAuthHeaders(),
            }
        );

        return response.data;
    } catch (error) {
        console.error(
            "REVIEW RETURN REQUEST ERROR:",
            error.response?.data || error.message
        );

        throw error;
    }
};

// -----------------------------------------------------
// ADMIN: UPLOAD A PRIVATE RETURN LABEL
// POST /orders/:id/returns/:returnId/label
// -----------------------------------------------------
export const uploadReturnLabel = async (orderId, returnId, file) => {
    if (!orderId || !returnId) {
        throw new Error("Order ID and return ID are required");
    }
    if (!file) {
        throw new Error("Select a return label file");
    }

    const formData = new FormData();
    formData.append("returnLabel", file);

    try {
        const response = await axios.post(
            `${API_URL}/${orderId}/returns/${returnId}/label`,
            formData,
            {
                withCredentials: true,
                headers: {
                    ...getAuthHeaders(),
                },
            }
        );
        return response.data;
    } catch (error) {
        console.error("UPLOAD RETURN LABEL ERROR:", error.response?.data || error.message);
        throw error;
    }
};

// -----------------------------------------------------
// CUSTOMER / ADMIN: DOWNLOAD PRIVATE RETURN LABEL
// GET /orders/:id/returns/:returnId/label
// -----------------------------------------------------
export const downloadReturnLabel = async (orderId, returnId) => {
    if (!orderId || !returnId) {
        throw new Error("Order ID and return ID are required");
    }

    try {
        const response = await axios.get(
            `${API_URL}/${orderId}/returns/${returnId}/label`,
            {
                responseType: "blob",
                withCredentials: true,
                headers: getAuthHeaders(),
            }
        );
        return response.data;
    } catch (error) {
        console.error("DOWNLOAD RETURN LABEL ERROR:", error.response?.data || error.message);
        throw error;
    }
};

// -----------------------------------------------------
// ADMIN: ADVANCE RETURN STATUS
// PATCH /orders/:id/returns/:returnId/status
// -----------------------------------------------------
export const updateReturnRequestStatus = async (orderId, returnId, status) => {
    if (!orderId || !returnId) {
        throw new Error("Order ID and return ID are required");
    }
    if (!["in_transit", "received", "inspected"].includes(status)) {
        throw new Error("Invalid return status");
    }

    try {
        const response = await axios.patch(
            `${API_URL}/${orderId}/returns/${returnId}/status`,
            { status },
            {
                withCredentials: true,
                headers: getAuthHeaders(),
            }
        );
        return response.data;
    } catch (error) {
        console.error("UPDATE RETURN STATUS ERROR:", error.response?.data || error.message);
        throw error;
    }
};

// -----------------------------------------------------
// ADMIN: REFUND AN INSPECTED RETURN
// POST /orders/:id/returns/:returnId/refund
// -----------------------------------------------------
export const refundReturnRequest = async (orderId, returnId) => {
    if (!orderId || !returnId) {
        throw new Error("Order ID and return ID are required");
    }

    try {
        const response = await axios.post(
            `${API_URL}/${orderId}/returns/${returnId}/refund`,
            {},
            {
                withCredentials: true,
                headers: getAuthHeaders(),
            }
        );
        return response.data;
    } catch (error) {
        console.error("REFUND RETURN ERROR:", error.response?.data || error.message);
        throw error;
    }
};



// -----------------------------------------------------
// ADMIN: RECORD A COMPLETED MANUAL REFUND
// POST /orders/:id/returns/:returnId/manual-refund
// This records money already sent outside the webshop; it does not send money.
// -----------------------------------------------------
export const recordManualReturnRefund = async (orderId, returnId, refundData) => {
    if (!orderId || !returnId) throw new Error("Order ID and return ID are required");
    const amount = Number(refundData?.amount);
    if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) !== amount * 100) {
        throw new Error("Enter a valid refund amount");
    }
    if (!["swish", "bank_transfer"].includes(refundData?.method)) {
        throw new Error("Choose a supported manual refund method");
    }
    try {
        const response = await axios.post(
            `${API_URL}/${orderId}/returns/${returnId}/manual-refund`,
            {
                amount,
                method: refundData.method,
                reference: refundData.reference || "",
                note: refundData.note || "",
            },
            { withCredentials: true, headers: getAuthHeaders() },
        );
        return response.data;
    } catch (error) {
        console.error("RECORD MANUAL REFUND ERROR:", error.response?.data || error.message);
        throw error;
    }
};
