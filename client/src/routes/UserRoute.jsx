
import {
    Navigate,
    useLocation,
} from "react-router-dom";

import {
    isLoggedIn,
    isAdmin,
} from "../utils/auth";

function UserRoute({ children }) {
    const location = useLocation();

    // =========================
    // 🔐 NOT LOGGED IN
    // =========================

    if (!isLoggedIn()) {
        return (
            <Navigate
                to="/login"
                replace
                state={{
                    from:
                        location.pathname +
                        location.search,
                }}
            />
        );
    }

    // =========================
    // 👑 ADMIN
    // =========================

    if (isAdmin()) {
        return (
            <Navigate
                to="/admin/dashboard"
                replace
            />
        );
    }

    // =========================
    // 👤 NORMAL USER
    // =========================

    return children;
}

export default UserRoute;
