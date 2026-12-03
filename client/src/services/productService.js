
import api from "./api";

// =====================================================
// 🌐 API URL
// =====================================================

const API_URL = "/products";

console.log("🚀 PRODUCT API:", API_URL);

// =====================================================
// 🛠️ ERROR HANDLING
// =====================================================

const getErrorMessage = (error) => {
    return (
        error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        "Ett oväntat fel uppstod."
    );
};

const handleApiError = (operation, error) => {
    const status = error.response?.status;
    const message = getErrorMessage(error);

    console.error(`❌ ${operation} ERROR:`, {
        status,
        message,
        data: error.response?.data || null,
    });

    // Tokenförnyelse och eventuell utloggning
    // hanteras av interceptorn i services/api.js.
    // Ta inte bort token eller omdirigera här.

    return error;
};

// =====================================================
// 📦 GET ALL PRODUCTS
// =====================================================

export const getProducts = async (params = {}) => {
    try {
        const response = await api.get(API_URL, {
            params: {
                search: params.search || undefined,
                category: params.category || undefined,
                sort: params.sort || "newest",
            },
        });

        return response.data;
    } catch (error) {
        throw handleApiError("GET PRODUCTS", error);
    }
};

// =====================================================
// 📂 GET PRODUCT CATEGORIES
// =====================================================

export const getProductCategories = async () => {
    try {
        const response = await api.get(
            `${API_URL}/categories`
        );

        return response.data;
    } catch (error) {
        throw handleApiError(
            "GET PRODUCT CATEGORIES",
            error
        );
    }
};

// =====================================================
// 📦 GET SINGLE PRODUCT
// =====================================================

export const getProductById = async (id) => {
    try {
        const response = await api.get(
            `${API_URL}/${encodeURIComponent(id)}`
        );

        return response.data;
    } catch (error) {
        throw handleApiError("GET PRODUCT", error);
    }
};

// =====================================================
// ➕ CREATE PRODUCT
// =====================================================

export const createProduct = async (formData) => {
    try {
        console.log("📤 POSTING TO:", API_URL);

        if (!(formData instanceof FormData)) {
            throw new Error(
                "Produktinformationen måste skickas som FormData."
            );
        }

        const response = await api.post(
            API_URL,
            formData
        );

        return response.data;
    } catch (error) {
        if (!error.response) {
            console.error(
                "❌ CREATE PRODUCT ERROR:",
                error.message
            );

            throw error;
        }

        throw handleApiError("CREATE PRODUCT", error);
    }
};

// =====================================================
// ✏️ UPDATE PRODUCT
// =====================================================

export const updateProduct = async (id, formData) => {
    try {
        console.log("✏️ UPDATING PRODUCT:", id);

        const token = localStorage.getItem("token");

        console.log(
            "🔐 TOKEN:",
            token ? "FOUND ✅" : "MISSING ❌"
        );

        if (!id) {
            throw new Error("Produktens ID saknas.");
        }

        if (!(formData instanceof FormData)) {
            throw new Error(
                "Produktinformationen måste skickas som FormData."
            );
        }

        const response = await api.put(
            `${API_URL}/${encodeURIComponent(id)}`,
            formData
        );

        return response.data;
    } catch (error) {
        // Fel som saknar HTTP-svar, till exempel
        // valideringsfel ovan.

        if (!error.response) {
            console.error(
                "❌ UPDATE PRODUCT ERROR:",
                error.message
            );

            throw error;
        }

        throw handleApiError(
            "UPDATE PRODUCT",
            error
        );
    }
};

// =====================================================
// ❌ DELETE PRODUCT
// =====================================================

export const deleteProduct = async (id) => {
    try {
        const response = await api.delete(
            `${API_URL}/${encodeURIComponent(id)}`
        );

        return response.data;
    } catch (error) {
        throw handleApiError(
            "DELETE PRODUCT",
            error
        );
    }
};
