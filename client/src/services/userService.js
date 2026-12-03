
import api from "./api";

// =====================================================
// 🔐 AUTH CONFIG
// =====================================================

// Behåller stöd för befintliga anrop som skickar med token.
// Om token saknas får api.js möjlighet att försöka förnya sessionen.
const authConfig = (token) => ({
    ...(token && token !== "null" && token !== "undefined"
        ? {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        }
        : {}),
});

// =====================================================
// ❌ ERROR HELPER
// =====================================================

const getErrorMessage = (error, fallback) => {
    return (
        error?.response?.data?.message ||
        error?.message ||
        fallback
    );
};

const request = async (callback, fallback) => {
    try {
        const res = await callback();
        return res.data;
    } catch (error) {
        throw new Error(
            getErrorMessage(error, fallback)
        );
    }
};

// =====================================================
// 👑 ADMIN - GET ALL USERS
// =====================================================

export const getUsers = (token) =>
    request(
        () => api.get("/users", authConfig(token)),
        "Failed to fetch users."
    );

// =====================================================
// 👑 ADMIN - GET SINGLE USER
// =====================================================

export const getUserById = (token, id) => {
    if (!id) {
        throw new Error("User ID is required.");
    }

    return request(
        () => api.get(
            `/users/${encodeURIComponent(id)}`,
            authConfig(token)
        ),
        "Failed to fetch user."
    );
};

// =====================================================
// 👑 ADMIN - UPDATE USER
// =====================================================

export const updateUser = (token, id, data) => {
    if (!id) {
        throw new Error("User ID is required.");
    }

    return request(
        () => api.put(
            `/users/${encodeURIComponent(id)}`,
            data,
            authConfig(token)
        ),
        "Failed to update user."
    );
};

// =====================================================
// 👑 ADMIN - DELETE USER
// =====================================================

export const deleteUser = (token, id) => {
    if (!id) {
        throw new Error("User ID is required.");
    }

    return request(
        () => api.delete(
            `/users/${encodeURIComponent(id)}`,
            authConfig(token)
        ),
        "Failed to delete user."
    );
};

// =====================================================
// 👤 GET PROFILE
// =====================================================

export const getProfile = (token) =>
    request(
        () => api.get("/users/me", authConfig(token)),
        "Failed to fetch profile."
    );

// =====================================================
// 👤 UPDATE PROFILE
// =====================================================

export const updateProfile = (token, data) =>
    request(
        () => api.put(
            "/users/me",
            data,
            authConfig(token)
        ),
        "Failed to update profile."
    );

// =====================================================
// 🔐 CHANGE PASSWORD
// =====================================================

export const changePassword = (token, data) =>
    request(
        () => api.put(
            "/users/change-password",
            data,
            authConfig(token)
        ),
        "Failed to change password."
    );

// =====================================================
// 📍 GET ADDRESSES
// =====================================================

export const getAddresses = (token) =>
    request(
        () => api.get(
            "/users/me/addresses",
            authConfig(token)
        ),
        "Failed to fetch addresses."
    );

// =====================================================
// 📍 ADD ADDRESS
// =====================================================

export const addAddress = (token, data) =>
    request(
        () => api.post(
            "/users/me/addresses",
            data,
            authConfig(token)
        ),
        "Failed to add address."
    );

// =====================================================
// ⭐ SET PRIMARY / DEFAULT ADDRESS
// =====================================================

export const setDefaultAddress = (token, id) => {
    if (!id) {
        throw new Error("Address ID is required.");
    }

    return request(
        () => api.put(
            `/users/me/addresses/${encodeURIComponent(id)}/default`,
            {},
            authConfig(token)
        ),
        "Failed to set primary address."
    );
};

// =====================================================
// 📍 DELETE ADDRESS
// =====================================================

export const deleteAddress = (token, id) => {
    if (!id) {
        throw new Error("Address ID is required.");
    }

    return request(
        () => api.delete(
            `/users/me/addresses/${encodeURIComponent(id)}`,
            authConfig(token)
        ),
        "Failed to delete address."
    );
};
