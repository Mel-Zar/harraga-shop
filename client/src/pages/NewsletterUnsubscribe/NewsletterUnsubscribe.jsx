import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

export default function NewsletterUnsubscribe() {
    const [searchParams] = useSearchParams();
    const token = searchParams.get("token") || "";

    const [status, setStatus] = useState("confirm");
    const [message, setMessage] = useState(
        "Vill du avregistrera dig från vårt nyhetsbrev?"
    );

    // Prevent duplicate requests if React runs effects twice in development.
    const requestStarted = useRef(false);

    const handleUnsubscribe = async () => {
        if (requestStarted.current || status === "loading") {
            return;
        }

        if (!token) {
            setStatus("error");
            setMessage(
                "Avregistreringslänken saknar token eller är felaktig."
            );
            return;
        }

        requestStarted.current = true;
        setStatus("loading");
        setMessage("Vi behandlar din avregistrering...");

        try {
            const response = await fetch(
                "/api/newsletter/unsubscribe/token",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ token }),
                }
            );

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    data.message ||
                    "Det gick inte att avregistrera nyhetsbrevet."
                );
            }

            setStatus("success");
            setMessage(
                data.message ||
                "Du har nu avregistrerat dig från nyhetsbrevet."
            );
        } catch (error) {
            // Allow the user to retry after a failed request.
            requestStarted.current = false;
            setStatus("error");
            setMessage(
                error.message ||
                "Ett fel uppstod. Försök igen senare."
            );
        }
    };

    useEffect(() => {
        if (!token) {
            setStatus("error");
            setMessage(
                "Avregistreringslänken saknar token eller är felaktig."
            );
        }
    }, [token]);

    return (
        <section
            style={{
                maxWidth: "640px",
                margin: "70px auto",
                padding: "32px 24px",
                textAlign: "center",
                border: "1px solid #e5e5e5",
                borderRadius: "12px",
                background: "#fff",
                color: "#222",
            }}
        >
            <h1 style={{ marginBottom: "20px" }}>
                {status === "success"
                    ? "Avregistrering klar"
                    : status === "error"
                        ? "Avregistrering kunde inte genomföras"
                        : status === "loading"
                            ? "Avregistrerar nyhetsbrev"
                            : "Avregistrera nyhetsbrev"}
            </h1>

            <p
                role="status"
                aria-live="polite"
                style={{
                    lineHeight: 1.6,
                    marginBottom: "28px",
                }}
            >
                {message}
            </p>

            {status === "confirm" && token && (
                <button
                    type="button"
                    onClick={handleUnsubscribe}
                    disabled={status === "loading"}
                    style={{
                        display: "inline-block",
                        marginBottom: "20px",
                        padding: "12px 24px",
                        border: "none",
                        borderRadius: "6px",
                        background: "#222",
                        color: "#fff",
                        cursor: "pointer",
                    }}
                >
                    Avregistrera
                </button>
            )}

            {status === "loading" && (
                <p>Vänta lite...</p>
            )}

            {status === "error" && token && (
                <button
                    type="button"
                    onClick={handleUnsubscribe}
                    style={{
                        display: "inline-block",
                        marginBottom: "20px",
                        padding: "12px 24px",
                        border: "none",
                        borderRadius: "6px",
                        background: "#222",
                        color: "#fff",
                        cursor: "pointer",
                    }}
                >
                    Försök igen
                </button>
            )}

            <div>
                <Link
                    to="/"
                    style={{
                        display: "inline-block",
                        padding: "12px 24px",
                        borderRadius: "6px",
                        background: "#222",
                        color: "#fff",
                        textDecoration: "none",
                    }}
                >
                    Till startsidan
                </Link>
            </div>
        </section>
    );
}
