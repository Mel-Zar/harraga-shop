import api from "./api";

// =====================================================
// 🔐 PROTECTED API REQUESTS
// =====================================================

export const getProtectedData = async () => {
    try {
        const response = await api.get("/protected");
        return response.data;
    } catch (error) {
        throw new Error(
            error?.response?.data?.message ||
            error?.message ||
            "Failed to fetch protected data"
        );
    }
};