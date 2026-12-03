
import {
    Navigate,
    useLocation,
} from "react-router-dom";

import {
    isLoggedIn,
} from "../utils/auth";

function ProtectedRoute({ children }) {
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

    return children;
}

export default ProtectedRoute;
