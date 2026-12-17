
import { useEffect, useState, lazy, Suspense } from "react";

import {
  BrowserRouter as Router,
  Routes,
  Route,
  useLocation,
} from "react-router-dom";

// =====================================================
// AUTH PAGES - LAZY LOADING
// =====================================================

const Login = lazy(() => import("./pages/Login/Login"));
const Register = lazy(() => import("./pages/Register/Register"));
const RegisterCaptcha = lazy(() => import("./pages/Register/RegisterCaptcha"));
const VerifyEmail = lazy(() => import("./pages/VerifyEmail/VerifyEmail"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword/ResetPassword"));

// =====================================================
// PUBLIC / PRODUCT PAGES
// =====================================================

const Home = lazy(() => import("./pages/Home/Home"));
const Products = lazy(() => import("./pages/Products/Products"));
const Product = lazy(() => import("./pages/Product/Product"));

// =====================================================
// CUSTOMER SERVICE
// =====================================================

const CustomerService = lazy(() => import("./pages/CustomerService/CustomerService"));

// =====================================================
// CART / CHECKOUT
// =====================================================

const Cart = lazy(() => import("./pages/Cart/Cart"));
const Checkout = lazy(() => import("./pages/Checkout/Checkout"));

// =====================================================
// PAYMENT
// =====================================================

const PaymentSuccess = lazy(() => import("./pages/PaymentSuccess/PaymentSuccess"));
const PaymentCancel = lazy(() => import("./pages/PaymentCancel/PaymentCancel"));

// =====================================================
// ADMIN
// =====================================================

const CreateProduct = lazy(() => import("./pages/Admin/CreateProduct"));
const Dashboard = lazy(() => import("./pages/Admin/Dashboard"));
const Orders = lazy(() => import("./pages/Admin/Orders"));
const OrderDetail = lazy(() => import("./pages/Admin/OrderDetail"));
const Users = lazy(() => import("./pages/Admin/Users"));
const Returns = lazy(() => import("./pages/Admin/Returns"));

// NEWSLETTER ADMIN
const Newsletter = lazy(() => import("./pages/Admin/Newsletter"));

// =====================================================
// NEWSLETTER UNSUBSCRIBE
// =====================================================

const NewsletterUnsubscribe = lazy(
  () => import("./pages/NewsletterUnsubscribe/NewsletterUnsubscribe")
);

// =====================================================
// ACCOUNT
// =====================================================

const Profile = lazy(() => import("./pages/Account/Profile"));
const MyOrders = lazy(() => import("./pages/Account/MyOrders"));
const OrderDetails = lazy(() => import("./pages/Account/OrderDetails"));
const EditProfile = lazy(() => import("./pages/Account/EditProfile"));
const ChangePassword = lazy(() => import("./pages/Account/ChangePassword"));
const AddressBook = lazy(() => import("./pages/Account/AddressBook"));

// =====================================================
// COMPONENTS
// =====================================================

import Navbar from "./components/Navbar/Navbar";
import Footer from "./components/Footer/Footer";

// =====================================================
// ROUTES
// =====================================================

import AdminRoute from "./routes/AdminRoute";
import UserRoute from "./routes/UserRoute";

// =====================================================
// SERVICES
// =====================================================

import { getProtectedData } from "./services/protectedService";
import api from "./services/api";

// =====================================================
// AUTH UTILITIES
// =====================================================

import {
  updateStoredUser,
  logout,
} from "./utils/auth";

// =====================================================
// LOADING COMPONENT
// =====================================================

function PageLoader() {
  return (
    <div
      style={{
        minHeight: "50vh",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        fontSize: "16px",
      }}
    >
      Loading...
    </div>
  );
}

// =====================================================
// APP LAYOUT
// =====================================================

function AppLayout() {
  const location = useLocation();

  const isCaptchaPage =
    location.pathname === "/register/captcha";

  return (
    <div className={`app${isCaptchaPage ? " app--captcha" : ""}`}>
      <Navbar />

      <main
        className={
          isCaptchaPage
            ? "captcha-page-layout"
            : "app-content"
        }
      >
        <Suspense fallback={<PageLoader />}>
          <Routes>

            {/* HOME */}
            <Route path="/" element={<Home />} />

            {/* AUTH */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            <Route
              path="/register/captcha"
              element={<RegisterCaptcha />}
            />

            {/* EMAIL VERIFICATION */}
            <Route
              path="/verify-email/:userId/:token"
              element={<VerifyEmail />}
            />

            {/* PASSWORD */}
            <Route
              path="/forgot-password"
              element={<ForgotPassword />}
            />

            <Route
              path="/reset-password/:token"
              element={<ResetPassword />}
            />

            {/* CUSTOMER SERVICE */}
            <Route
              path="/kundservice"
              element={<CustomerService />}
            />

            {/* PRODUCTS */}
            <Route
              path="/products"
              element={<Products />}
            />

            <Route
              path="/products/:id"
              element={<Product />}
            />

            {/* CART / CHECKOUT */}
            <Route
              path="/cart"
              element={<Cart />}
            />

            <Route
              path="/checkout"
              element={<Checkout />}
            />

            {/* PAYMENT */}
            <Route
              path="/payment/success"
              element={<PaymentSuccess />}
            />

            <Route
              path="/payment/cancel"
              element={<PaymentCancel />}
            />

            {/* PUBLIC NEWSLETTER UNSUBSCRIBE */}
            <Route
              path="/newsletter/unsubscribe"
              element={<NewsletterUnsubscribe />}
            />

            {/* USER ACCOUNT */}
            <Route
              path="/profile"
              element={
                <UserRoute>
                  <Profile />
                </UserRoute>
              }
            />

            <Route
              path="/profile/orders"
              element={
                <UserRoute>
                  <MyOrders />
                </UserRoute>
              }
            />

            <Route
              path="/profile/orders/:id"
              element={
                <UserRoute>
                  <OrderDetails />
                </UserRoute>
              }
            />

            <Route
              path="/profile/edit"
              element={
                <UserRoute>
                  <EditProfile />
                </UserRoute>
              }
            />

            <Route
              path="/profile/password"
              element={
                <UserRoute>
                  <ChangePassword />
                </UserRoute>
              }
            />

            <Route
              path="/profile/address"
              element={
                <UserRoute>
                  <AddressBook />
                </UserRoute>
              }
            />

            {/* ADMIN */}
            <Route
              path="/admin/dashboard"
              element={
                <AdminRoute>
                  <Dashboard />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/create"
              element={
                <AdminRoute>
                  <CreateProduct />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/products/create"
              element={
                <AdminRoute>
                  <CreateProduct />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/orders"
              element={
                <AdminRoute>
                  <Orders />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/orders/:id"
              element={
                <AdminRoute>
                  <OrderDetail />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/returns"
              element={
                <AdminRoute>
                  <Returns />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/users"
              element={
                <AdminRoute>
                  <Users />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/products"
              element={
                <AdminRoute>
                  <Products />
                </AdminRoute>
              }
            />

            {/* ADMIN NEWSLETTER */}
            <Route
              path="/admin/newsletter"
              element={
                <AdminRoute>
                  <Newsletter />
                </AdminRoute>
              }
            />

            {/* 404 */}
            <Route
              path="*"
              element={
                <div
                  style={{
                    maxWidth: "1200px",
                    margin: "80px auto",
                    padding: "20px",
                    textAlign: "center",
                  }}
                >
                  <h1>404</h1>
                  <p>Page not found.</p>
                </div>
              }
            />

          </Routes>
        </Suspense>
      </main>

      <Footer />
    </div>
  );
}

// =====================================================
// APP - SESSION INITIALIZATION
// =====================================================

function App() {
  const [authChecking, setAuthChecking] = useState(true);

  useEffect(() => {
    let mounted = true;

    const initializeAuth = async () => {
      const storedToken = localStorage.getItem("token");

      try {
        // =====================================
        // 1. RESTORE SESSION IF TOKEN IS MISSING
        // =====================================

        if (
          !storedToken ||
          storedToken === "null" ||
          storedToken === "undefined"
        ) {
          const refreshResponse = await api.post(
            "/auth/refresh",
            {}
          );

          const newToken =
            refreshResponse.data?.accessToken;

          // No active session is a normal logged-out state.
          if (!newToken) {
            if (refreshResponse.data?.authenticated === false) {
              if (mounted) {
                setAuthChecking(false);
              }
              return;
            }

            throw new Error(
              "Refresh response did not contain an access token."
            );
          }

          localStorage.setItem("token", newToken);

          window.dispatchEvent(
            new Event("auth-change")
          );
        }

        // =====================================
        // 2. VERIFY SESSION AND GET USER
        // =====================================

        const data = await getProtectedData();

        if (data?.user) {
          updateStoredUser(data.user);
        }

        console.log(
          "✅ AUTH SESSION RESTORED:",
          Boolean(data?.user)
        );

      } catch (error) {
        const status = error?.response?.status;

        // Clear stale authentication only when necessary.
        // Avoid duplicate logout calls from api.js.
        if (
          (status === 401 || status === 403) &&
          (
            localStorage.getItem("token") ||
            localStorage.getItem("user")
          )
        ) {
          logout();
        }

        // A missing session is expected when logged out.
        // Do not print it as an application error.
        if (status !== 401 && status !== 403) {
          console.log(
            "ℹ️ AUTH SESSION CHECK:",
            error?.response?.data?.message ||
            error.message
          );
        }

      } finally {
        if (mounted) {
          setAuthChecking(false);
        }
      }
    };

    initializeAuth();

    return () => {
      mounted = false;
    };
  }, []);

  // =====================================
  // WAIT FOR AUTH INITIALIZATION
  // =====================================

  if (authChecking) {
    return <PageLoader />;
  }

  return (
    <Router>
      <AppLayout />
    </Router>
  );
}

export default App;
