
import axios from "axios";
import { getToken, logout } from "../utils/auth";

// =====================================================
// 🔗 API URL
// =====================================================

const BASE_URL = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:5050/api"
).replace(/\/+$/, "");

const currentHost =
    typeof window !== "undefined"
        ? window.location.hostname
        : "localhost";

const API_BASE_URL = BASE_URL.replace(
    /^(https?:\/\/)(localhost|127\.0\.0\.1)(?=[:/]|$)/i,
    `$1${currentHost}`
);

// =====================================================
// 🌐 AXIOS INSTANCE
// =====================================================

const api = axios.create({
    baseURL: API_BASE_URL,
    withCredentials: true,
    headers: {
        "Content-Type": "application/json",
    },
});

// =====================================================
// 🔄 REFRESH CONTROL
// =====================================================

let refreshPromise = null;
let logoutStarted = false;

const refreshAccessToken = async () => {
    if (!refreshPromise) {
        refreshPromise = axios.post(
            `${API_BASE_URL}/auth/refresh`,
            {},
            {
                withCredentials: true,
            }
        )
            .then((response) => {
                const newToken = response.data?.accessToken;

                if (!newToken) {
                    throw new Error(
                        "Refresh response did not contain an access token."
                    );
                }

                localStorage.setItem("token", newToken);

                window.dispatchEvent(
                    new Event("auth-change")
                );

                logoutStarted = false;

                return newToken;
            })
            .finally(() => {
                refreshPromise = null;
            });
    }

    return refreshPromise;
};

// =====================================================
// 🔐 REQUEST INTERCEPTOR
// =====================================================

api.interceptors.request.use(
    (config) => {
        const token = getToken();

        if (token) {
            config.headers = config.headers || {};
            config.headers.Authorization = `Bearer ${token}`;
        }

        return config;
    },
    (error) => Promise.reject(error)
);

// =====================================================
// 🔄 RESPONSE INTERCEPTOR
// =====================================================

api.interceptors.response.use(
    (response) => response,

    async (error) => {
        const originalRequest = error.config;

        if (!originalRequest) {
            return Promise.reject(error);
        }

        const requestUrl = originalRequest.url || "";

        // Förnya inte token för auth-anrop.
        if (requestUrl.includes("/auth/")) {
            return Promise.reject(error);
        }

        // Endast 401 ska utlösa tokenförnyelse.
        if (
            error.response?.status !== 401 ||
            originalRequest._retry
        ) {
            return Promise.reject(error);
        }

        originalRequest._retry = true;

        try {
            const newToken = await refreshAccessToken();

            originalRequest.headers =
                originalRequest.headers || {};

            originalRequest.headers.Authorization =
                `Bearer ${newToken}`;

            return api(originalRequest);

        } catch (refreshError) {

            const status = refreshError.response?.status;

            // Logga endast ut när refresh-token är ogiltig
            // eller saknas. Behåll sessionen vid nätverksfel
            // och tillfälliga serverfel.

            if (
                (status === 401 || status === 403) &&
                !logoutStarted
            ) {
                logoutStarted = true;
                logout();
            }

            return Promise.reject(refreshError);
        }
    }
);

export default api;
