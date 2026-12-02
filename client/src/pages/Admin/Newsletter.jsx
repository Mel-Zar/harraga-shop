
import { useCallback, useEffect, useState } from "react";
import {
    getNewsletterSubscriberCount,
    sendNewsletter,
} from "../../services/newsletterService.js";

// Get the access token
const getAccessToken = () => {
    let token =
        localStorage.getItem("accessToken") ||
        localStorage.getItem("token");

    if (!token) return null;

    // Om token av misstag sparats som en JSON-sträng
    try {
        const parsedToken = JSON.parse(token);

        if (typeof parsedToken === "string") {
            token = parsedToken;
        }
    } catch {
        // Token är redan en vanlig sträng
    }

    return token.trim() || null;
};

// Hämta prenumeranter från backend
const getNewsletterSubscribersList = async (accessToken) => {
    const response = await fetch("/api/newsletter/subscribers", {
        method: "GET",
        headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
        },
        credentials: "include",
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            data.message || "Kunde inte hämta prenumeranterna."
        );
    }

    return data;
};

const Newsletter = () => {
    const [subscriberCount, setSubscriberCount] = useState(null);
    const [subscribers, setSubscribers] = useState([]);

    const [subject, setSubject] = useState("");
    const [message, setMessage] = useState("");

    const [loadingCount, setLoadingCount] = useState(false);
    const [loadingSubscribers, setLoadingSubscribers] = useState(false);
    const [sending, setSending] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // Hämta antal prenumeranter
    const loadSubscriberCount = useCallback(async () => {
        const accessToken = getAccessToken();

        if (!accessToken) {
            setError("Du måste logga in som administratör.");
            return;
        }

        try {
            setLoadingCount(true);

            const data = await getNewsletterSubscriberCount(accessToken);

            const count =
                data.count ??
                data.subscriberCount ??
                data.totalSubscribers ??
                data.total ??
                0;

            setSubscriberCount(Number(count));
        } catch (err) {
            setError(
                err.message || "Kunde inte hämta antal prenumeranter."
            );
        } finally {
            setLoadingCount(false);
        }
    }, []);

    // Hämta hela prenumerantlistan
    const loadSubscribers = useCallback(async () => {
        const accessToken = getAccessToken();

        if (!accessToken) {
            setError("Du måste logga in som administratör.");
            return;
        }

        try {
            setLoadingSubscribers(true);
            setError("");

            const data = await getNewsletterSubscribersList(accessToken);

            setSubscribers(
                Array.isArray(data.subscribers)
                    ? data.subscribers
                    : []
            );

            if (typeof data.count === "number") {
                setSubscriberCount(data.count);
            }
        } catch (err) {
            setError(
                err.message || "Kunde inte hämta prenumeranterna."
            );
        } finally {
            setLoadingSubscribers(false);
        }
    }, []);

    // Ladda antal och prenumeranter när admin-sidan öppnas
    const loadNewsletterData = useCallback(async () => {
        await Promise.all([
            loadSubscriberCount(),
            loadSubscribers(),
        ]);
    }, [loadSubscriberCount, loadSubscribers]);

    useEffect(() => {
        loadNewsletterData();
    }, [loadNewsletterData]);

    // Skicka nyhetsbrev
    const handleSubmit = async (e) => {
        e.preventDefault();

        if (sending) return;

        const accessToken = getAccessToken();

        if (!accessToken) {
            setError("Du måste logga in som administratör.");
            return;
        }

        const cleanSubject = subject.trim();
        const cleanMessage = message.trim();

        if (!cleanSubject || !cleanMessage) {
            setError("Fyll i både ämne och meddelande.");
            return;
        }

        const confirmed = window.confirm(
            `Vill du skicka detta nyhetsbrev till ${subscriberCount ?? subscribers.length} prenumeranter?`
        );

        if (!confirmed) return;

        try {
            setSending(true);
            setError("");
            setSuccess("");

            await sendNewsletter(
                accessToken,
                cleanSubject,
                cleanMessage
            );

            setSuccess("Nyhetsbrevet har skickats.");
            setSubject("");
            setMessage("");

            await loadNewsletterData();
        } catch (err) {
            setError(
                err.message || "Kunde inte skicka nyhetsbrevet."
            );
        } finally {
            setSending(false);
        }
    };

    // Formatera datum
    const formatDate = (date) => {
        if (!date) return "—";

        const parsedDate = new Date(date);

        if (Number.isNaN(parsedDate.getTime())) {
            return "—";
        }

        return parsedDate.toLocaleDateString("sv-SE", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        });
    };

    return (
        <main
            style={{
                maxWidth: "1000px",
                margin: "40px auto",
                padding: "20px",
            }}
        >
            <h1>Newsletter Admin</h1>

            {/* Prenumerantantal */}
            <section
                style={{
                    border: "1px solid #ddd",
                    borderRadius: "10px",
                    padding: "20px",
                    marginBottom: "25px",
                }}
            >
                <h2>Subscribers</h2>

                <p>
                    {loadingCount
                        ? "Loading subscriber count..."
                        : subscriberCount === null
                            ? "Subscriber count unavailable."
                            : `Current subscribers: ${subscriberCount}`}
                </p>

                <button
                    type="button"
                    onClick={loadNewsletterData}
                    disabled={loadingCount || loadingSubscribers}
                >
                    {loadingCount || loadingSubscribers
                        ? "Loading..."
                        : "Refresh subscribers"}
                </button>
            </section>

            {/* Prenumerantlista */}
            <section
                style={{
                    border: "1px solid #ddd",
                    borderRadius: "10px",
                    padding: "20px",
                    marginBottom: "25px",
                }}
            >
                <h2>Subscriber List</h2>

                {loadingSubscribers ? (
                    <p>Loading subscribers...</p>
                ) : subscribers.length === 0 ? (
                    <p>No subscribers found.</p>
                ) : (
                    <div
                        style={{
                            width: "100%",
                            overflowX: "auto",
                        }}
                    >
                        <table
                            style={{
                                width: "100%",
                                borderCollapse: "collapse",
                                textAlign: "left",
                            }}
                        >
                            <thead>
                                <tr>
                                    <th
                                        style={{
                                            padding: "12px",
                                            borderBottom: "1px solid #ddd",
                                        }}
                                    >
                                        Email
                                    </th>

                                    <th
                                        style={{
                                            padding: "12px",
                                            borderBottom: "1px solid #ddd",
                                        }}
                                    >
                                        Subscribed
                                    </th>
                                </tr>
                            </thead>

                            <tbody>
                                {subscribers.map((subscriber) => (
                                    <tr key={subscriber._id}>
                                        <td
                                            style={{
                                                padding: "12px",
                                                borderBottom: "1px solid #eee",
                                            }}
                                        >
                                            {subscriber.email}
                                        </td>

                                        <td
                                            style={{
                                                padding: "12px",
                                                borderBottom: "1px solid #eee",
                                            }}
                                        >
                                            {formatDate(
                                                subscriber.newsletterSubscribedAt
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {/* Skicka nyhetsbrev */}
            <section
                style={{
                    border: "1px solid #ddd",
                    borderRadius: "10px",
                    padding: "20px",
                }}
            >
                <h2>Send Newsletter</h2>

                <form onSubmit={handleSubmit}>
                    <label
                        htmlFor="newsletter-subject"
                        style={{
                            display: "block",
                            marginBottom: "8px",
                        }}
                    >
                        Subject
                    </label>

                    <input
                        id="newsletter-subject"
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        maxLength={200}
                        required
                        style={{
                            width: "100%",
                            boxSizing: "border-box",
                            padding: "12px",
                            marginBottom: "20px",
                        }}
                    />

                    <label
                        htmlFor="newsletter-message"
                        style={{
                            display: "block",
                            marginBottom: "8px",
                        }}
                    >
                        Message
                    </label>

                    <textarea
                        id="newsletter-message"
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        rows={10}
                        required
                        style={{
                            width: "100%",
                            boxSizing: "border-box",
                            padding: "12px",
                            marginBottom: "20px",
                            resize: "vertical",
                        }}
                    />

                    <button
                        type="submit"
                        disabled={sending}
                    >
                        {sending
                            ? "Sending..."
                            : "Send newsletter"}
                    </button>
                </form>
            </section>

            {error && (
                <p
                    role="alert"
                    style={{
                        color: "red",
                        marginTop: "20px",
                    }}
                >
                    {error}
                </p>
            )}

            {success && (
                <p
                    role="status"
                    style={{
                        color: "green",
                        marginTop: "20px",
                    }}
                >
                    {success}
                </p>
            )}
        </main>
    );
};

export default Newsletter;
