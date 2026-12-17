import { useEffect, useContext, useState, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import CartContext from "../../context/CartContext";
import api from "../../services/api";

function PaymentSuccess() {
    const [searchParams] = useSearchParams();
    const { clearCart } = useContext(CartContext);

    const [paymentStatus, setPaymentStatus] = useState("checking");
    const [orderNumber, setOrderNumber] = useState("");
    const hasHandledPaidPayment = useRef(false);

    useEffect(() => {
        let cancelled = false;

        const verifyPayment = async () => {
            const sessionId = searchParams.get("session_id");

            if (!sessionId) {
                setPaymentStatus("error");
                return;
            }

            try {
                const response = await api.get(
                    `/orders/stripe-session/${encodeURIComponent(sessionId)}/payment-status`
                );

                if (cancelled) return;

                if (response.data?.paymentStatus === "paid") {
                    setPaymentStatus("paid");
                    setOrderNumber(response.data.orderNumber || "");

                    // Avoid clearing the cart or showing the success message more than once.
                    if (!hasHandledPaidPayment.current) {
                        hasHandledPaidPayment.current = true;
                        clearCart(false);
                        toast.success("Payment successful! Thank you for your order.");
                    }
                } else {
                    setPaymentStatus("pending");
                }
            } catch (error) {
                console.error("Payment verification failed:", error);
                if (!cancelled) {
                    setPaymentStatus("error");
                }
            }
        };

        verifyPayment();

        return () => {
            cancelled = true;
        };
    }, [searchParams, clearCart]);

    return (
        <div
            style={{
                maxWidth: "700px",
                margin: "80px auto",
                padding: "40px 20px",
                textAlign: "center",
            }}
        >
            {paymentStatus === "checking" && (
                <>
                    <h1>Checking your payment...</h1>
                    <p>Please wait while we verify your payment.</p>
                </>
            )}

            {paymentStatus === "paid" && (
                <>
                    <h1>🎉 Payment Successful!</h1>
                    <p style={{ marginTop: "20px", fontSize: "18px" }}>
                        Your payment was successful!
                    </p>
                    <p style={{ marginTop: "10px" }}>
                        Your order has been received.
                    </p>
                    {orderNumber && <p>Order number: {orderNumber}</p>}
                </>
            )}

            {paymentStatus === "pending" && (
                <>
                    <h1>Payment is being confirmed</h1>
                    <p>Please wait a moment and check your order status.</p>
                </>
            )}

            {paymentStatus === "error" && (
                <>
                    <h1>Unable to verify payment</h1>
                    <p>Your payment could not be verified right now.</p>
                    <p>Please check your orders before trying to pay again.</p>
                </>
            )}

            <div
                style={{
                    marginTop: "30px",
                    display: "flex",
                    gap: "15px",
                    justifyContent: "center",
                    flexWrap: "wrap",
                }}
            >
                <Link
                    to="/products"
                    style={{
                        padding: "12px 24px",
                        textDecoration: "none",
                        borderRadius: "6px",
                        background: "#000",
                        color: "#fff",
                    }}
                >
                    Continue Shopping
                </Link>

                <Link
                    to="/"
                    style={{
                        padding: "12px 24px",
                        textDecoration: "none",
                        borderRadius: "6px",
                        border: "1px solid #ccc",
                        color: "#000",
                    }}
                >
                    Go Home
                </Link>
            </div>
        </div>
    );
}

export default PaymentSuccess;
