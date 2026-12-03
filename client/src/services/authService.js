
import { saveUser } from "../utils/auth";

// =====================================================
// API URL - ENV
// =====================================================

const configuredApiUrl = import.meta.env.VITE_API_URL;

if (!configuredApiUrl) {
    throw new Error("VITE_API_URL saknas i .env");
}

const API_BASE_URL = configuredApiUrl.replace(/\/+$/, "");
const API_URL = `${API_BASE_URL}/auth`;

// =====================================================
// RESPONSE HELPER
// =====================================================

const parseResponse = async (res) => {
    let data = {};

    try {
        data = await res.json();
    } catch {
        data = {};
    }

    if (!res.ok) {
        const error = new Error(
            data.message ||
            data.error ||
            `Request failed with status ${res.status}`
        );

        error.status = res.status;
        error.response = {
            status: res.status,
            data,
        };

        throw error;
    }

    return data;
};

// =====================================================
// REQUEST HELPER
// =====================================================

const postJSON = async (endpoint, body) => {
    const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(body),
    });

    return parseResponse(res);
};

// =====================================================
// CHECK REGISTRATION AVAILABILITY
// =====================================================

export const checkRegistrationAvailability = async (
    username,
    email
) => {
    if (
        typeof username !== "string" ||
        typeof email !== "string"
    ) {
        throw new Error(
            "Användarnamn och e-postadress måste anges."
        );
    }

    const cleanUsername = username.trim().toLowerCase();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanUsername || !cleanEmail) {
        throw new Error(
            "Användarnamn och e-postadress måste anges."
        );
    }

    return postJSON("/check-availability", {
        username: cleanUsername,
        email: cleanEmail,
    });
};

// =====================================================
// REGISTER
// =====================================================

export const registerUser = async (userData) => {
    if (
        !userData ||
        typeof userData !== "object" ||
        Array.isArray(userData)
    ) {
        throw new Error(
            "Registreringsuppgifterna saknas eller är ogiltiga."
        );
    }

    if (
        typeof userData.captchaToken !== "string" ||
        !userData.captchaToken.trim()
    ) {
        throw new Error(
            "CAPTCHA-verifieringen saknas. Försök igen."
        );
    }

    return postJSON("/register", userData);
};

// =====================================================
// LOGIN
// =====================================================

export const loginUser = async (userData) => {
    const data = await postJSON("/login", userData);

    if (data?.accessToken && data?.user) {
        saveUser(data);
    }

    return data;
};

// =====================================================
// FORGOT PASSWORD
// =====================================================

export const forgotPassword = async (email) => {
    return postJSON("/forgot-password", {
        email,
    });
};

// =====================================================
// RESET PASSWORD
// =====================================================

export const resetPassword = async (
    token,
    password,
    confirmPassword
) => {
    return postJSON(
        `/reset-password/${encodeURIComponent(token)}`,
        {
            password,
            confirmPassword,
        }
    );
};

// =====================================================
// RESEND VERIFY EMAIL
// =====================================================

export const resendVerifyEmail = async (email) => {
    return postJSON("/resend-verify-email", {
        email,
    });
};

// =====================================================
// TWO-FACTOR LOGIN VERIFICATION
// =====================================================

export const verifyTwoFactorLogin = async (
    challengeToken,
    token,
    recoveryCode
) => {
    const response = await fetch(
        `${API_URL}/2fa/login-verify`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${challengeToken}`,
            },
            credentials: "include",
            body: JSON.stringify({
                token,
                recoveryCode,
            }),
        }
    );

    const data = await parseResponse(response);

    if (data?.accessToken && data?.user) {
        saveUser(data);
    }

    return data;
};

// =====================================================
// TWO-FACTOR ADMIN ENROLLMENT SETUP
// =====================================================

export const setupTwoFactorEnrollment = async (
    challengeToken
) => {
    const res = await fetch(
        `${API_URL}/2fa/enroll-setup`,
        {
            method: "POST",
            headers: {
                Authorization: `Bearer ${challengeToken}`,
            },
            credentials: "include",
        }
    );

    return parseResponse(res);
};

// =====================================================
// TWO-FACTOR ADMIN ENROLLMENT ENABLE
// =====================================================

export const enableTwoFactorEnrollment = async (
    challengeToken,
    token
) => {
    const res = await fetch(
        `${API_URL}/2fa/enroll-enable`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${challengeToken}`,
            },
            credentials: "include",
            body: JSON.stringify({ token }),
        }
    );

    return parseResponse(res);
};
