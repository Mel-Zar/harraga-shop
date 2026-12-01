// =====================================================
// API URL
// =====================================================

const configuredApiUrl = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:5050/api"
).replace(/\/+$/, "");

const currentHost =
    typeof window !== "undefined"
        ? window.location.hostname
        : "localhost";

const API_BASE_URL = configuredApiUrl.replace(
    /^(https?:\/\/)(localhost|127\.0\.0\.1)(?=[:/]|$)/i,
    `$1${currentHost}`
);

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

    // CAPTCHA måste vara godkänd innan registrering.
    if (
        typeof userData.captchaToken !== "string" ||
        !userData.captchaToken.trim()
    ) {
        throw new Error(
            "CAPTCHA-verifieringen saknas. Försök igen."
        );
    }

    // Skicka samtliga registreringsfält vidare.
    return postJSON("/register", userData);
};

// =====================================================
// LOGIN
// =====================================================

export const loginUser = async (userData) => {
    const data = await postJSON("/login", userData);

    if (data?.accessToken) {
        localStorage.setItem("token", data.accessToken);
    }

    if (data?.user) {
        localStorage.setItem(
            "user",
            JSON.stringify(data.user)
        );
    }

    if (data?.accessToken && data?.user) {
        window.dispatchEvent(new Event("auth-change"));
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

    return parseResponse(response);
};

// =====================================================
// TWO-FACTOR ADMIN ENROLLMENT SETUP
// =====================================================

export const setupTwoFactorEnrollment = async (
    challengeToken
) => {
    const res = await fetch(`${API_URL}/2fa/enroll-setup`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${challengeToken}`,
        },
        credentials: "include",
    });

    return parseResponse(res);
};

// =====================================================
// TWO-FACTOR ADMIN ENROLLMENT ENABLE
// =====================================================

export const enableTwoFactorEnrollment = async (
    challengeToken,
    token
) => {
    const res = await fetch(`${API_URL}/2fa/enroll-enable`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${challengeToken}`,
        },
        credentials: "include",
        body: JSON.stringify({ token }),
    });

    return parseResponse(res);
};