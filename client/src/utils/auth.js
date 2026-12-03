
// =========================
// 💾 SAVE USER + TOKEN
// =========================

export const saveUser = (data) => {
    if (data?.accessToken) {
        localStorage.setItem("token", data.accessToken);
    }

    if (data?.user) {
        localStorage.setItem("user", JSON.stringify(data.user));
    }

    window.dispatchEvent(new Event("auth-change"));
};

// =========================
// 📦 GET USER
// =========================

export const getUser = () => {
    const user = localStorage.getItem("user");

    if (!user) return null;

    try {
        const parsedUser = JSON.parse(user);

        if (!parsedUser || typeof parsedUser !== "object") {
            localStorage.removeItem("user");
            return null;
        }

        return parsedUser;
    } catch (error) {
        console.error("GET USER ERROR:", error);
        localStorage.removeItem("user");
        return null;
    }
};

// =========================
// 🔐 GET TOKEN
// =========================

export const getToken = () => {
    const token = localStorage.getItem("token");

    return !token || ["null", "undefined"].includes(token)
        ? null
        : token;
};

// =========================
// 👑 CHECK ADMIN VALUE
// =========================

const checkAdminValue = (value) =>
    [true, "true", 1, "1"].includes(value);

// =========================
// 👑 IS ADMIN
// =========================

export const isAdmin = () => {
    const user = getUser();
    return Boolean(user && checkAdminValue(user.isAdmin));
};

// =========================
// ✅ IS LOGGED IN
// =========================

export const isLoggedIn = () =>
    Boolean(getToken() && getUser());

// =========================
// 👤 IS NORMAL USER
// =========================

export const isUser = () =>
    isLoggedIn() && !isAdmin();

// =========================
// 🔐 GET AUTH STATE
// =========================

export const getAuthState = () => {
    const token = getToken();
    const user = getUser();

    const admin = Boolean(
        user && checkAdminValue(user.isAdmin)
    );

    const loggedIn = Boolean(token && user);

    return {
        token,
        user,

        // Status som Navbar använder
        loggedIn,
        admin,

        // Behåll befintliga namn
        isLoggedIn: loggedIn,
        isAdmin: admin,

        normalUser: loggedIn && !admin,
    };
};

// =========================
// 🔄 UPDATE STORED USER
// =========================

export const updateStoredUser = (user) => {
    if (!user) return;

    localStorage.setItem("user", JSON.stringify(user));
    window.dispatchEvent(new Event("auth-change"));
};

// =========================
// 🚪 LOGOUT
// =========================

export const logout = () => {
    const API_BASE_URL = import.meta.env.VITE_API_URL;

    if (!API_BASE_URL) {
        console.error("VITE_API_URL saknas i .env");
    } else {
        const API_URL = API_BASE_URL.replace(/\/+$/, "");

        fetch(`${API_URL}/auth/logout`, {
            method: "POST",
            credentials: "include",
        }).catch((error) => {
            console.error("BACKEND LOGOUT ERROR:", error);
        });
    }

    localStorage.removeItem("token");
    localStorage.removeItem("user");

    window.dispatchEvent(new Event("auth-change"));
};
