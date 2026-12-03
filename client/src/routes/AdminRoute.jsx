
import { Navigate, useLocation } from "react-router-dom";
import {
    isLoggedIn,
    isAdmin,
} from "../utils/auth";

function AdminRoute({ children }) {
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
                    from: location.pathname,
                }}
            />
        );
    }

    // =========================
    // 👤 NORMAL USER
    // =========================

    if (!isAdmin()) {
        return (
            <Navigate
                to="/"
                replace
            />
        );
    }

    // =========================
    // 👑 ADMIN
    // =========================

    return children;
}

export default AdminRoute;
