
import { useState } from "react";
import {
    subscribeToNewsletter,
    unsubscribeFromNewsletter
} from "../../services/newsletterService.js";

const Newsletter = ({
    mode = "button",
    checked = false,
    onChange,
    subscribed = false,
    onSubscriptionChange
}) => {
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    const getAccessToken = () => {
        return (
            localStorage.getItem("accessToken") ||
            localStorage.getItem("token")
        );
    };

    // Checkbox-läge för Register
    if (mode === "checkbox") {
        return (
            <label className="register-newsletter-option">
                <input
                    type="checkbox"
                    name="newsletterSubscribed"
                    checked={checked}
                    onChange={(e) => onChange?.(e.target.checked)}
                />

                <span>
                    I would like to receive news, offers, and updates by email.
                    I can unsubscribe at any time.
                </span>
            </label>
        );
    }

    // Vanligt knapp-läge
    const handleSubscribe = async () => {
        if (loading) return;

        const accessToken = getAccessToken();

        if (!accessToken) {
            setMessage("Du måste logga in för att prenumerera.");
            return;
        }

        try {
            setLoading(true);
            setMessage("");
            setError("");

            await subscribeToNewsletter(
                accessToken,
                "newsletter_component"
            );

            setMessage("Du prenumererar nu på nyhetsbrevet!");
        } catch (err) {
            setError(
                err.message || "Kunde inte prenumerera. Försök igen."
            );
        } finally {
            setLoading(false);
        }
    };

    // Profil-läge: prenumerera eller avregistrera
    const handleProfileToggle = async () => {
        if (loading) return;

        const accessToken = getAccessToken();

        if (!accessToken) {
            setError("Du måste logga in för att ändra prenumerationen.");
            return;
        }

        try {
            setLoading(true);
            setMessage("");
            setError("");

            if (subscribed) {
                await unsubscribeFromNewsletter(
                    accessToken,
                    "profile"
                );
            } else {
                await subscribeToNewsletter(
                    accessToken,
                    "profile"
                );
            }

            const newStatus = !subscribed;

            onSubscriptionChange?.(newStatus);

            setMessage(
                newStatus
                    ? "You are now subscribed to the newsletter."
                    : "You have unsubscribed from the newsletter."
            );
        } catch (err) {
            setError(
                err.message || "Something went wrong. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    // Profil-läge
    if (mode === "profile") {
        return (
            <div
                style={{
                    marginTop: "35px",
                    padding: "20px",
                    border: "1px solid #ddd",
                    borderRadius: "10px"
                }}
            >
                <h2>Newsletter</h2>

                <p>
                    {subscribed
                        ? "You are subscribed to the newsletter."
                        : "You are not subscribed to the newsletter."}
                </p>

                <button
                    type="button"
                    onClick={handleProfileToggle}
                    disabled={loading}
                >
                    {loading
                        ? "Please wait..."
                        : subscribed
                            ? "Unsubscribe"
                            : "Subscribe"}
                </button>

                {message && (
                    <p
                        style={{
                            color: "green",
                            marginTop: "12px"
                        }}
                    >
                        {message}
                    </p>
                )}

                {error && (
                    <p
                        style={{
                            color: "red",
                            marginTop: "12px"
                        }}
                    >
                        {error}
                    </p>
                )}
            </div>
        );
    }

    // Befintligt knapp-läge
    return (
        <section>
            <h2>Prenumerera på vårt nyhetsbrev</h2>

            <p>
                Få nyheter och erbjudanden direkt till din inkorg.
            </p>

            <button
                type="button"
                onClick={handleSubscribe}
                disabled={loading}
            >
                {loading ? "Vänta..." : "Prenumerera"}
            </button>

            {message && <p>{message}</p>}

            {error && (
                <p style={{ color: "red" }}>
                    {error}
                </p>
            )}
        </section>
    );
};

export default Newsletter;
