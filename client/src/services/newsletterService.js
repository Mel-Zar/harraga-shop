
const API_BASE_URL = "/api";

const newsletterRequest = async (
    endpoint,
    method,
    accessToken,
    body = null
) => {
    const response = await fetch(
        `${API_BASE_URL}/newsletter${endpoint}`,
        {
            method,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${accessToken}`,
            },
            ...(body ? { body: JSON.stringify(body) } : {}),
            credentials: "include",
        }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            data.message || "Newsletter request failed"
        );
    }

    return data;
};

// Subscribe current logged-in user
// source: register, profile, newsletter_component, checkout or other
export const subscribeToNewsletter = (
    accessToken,
    source = "profile"
) => {
    return newsletterRequest(
        "/subscribe",
        "POST",
        accessToken,
        {
            source,
        }
    );
};

// Unsubscribe current logged-in user
// source: profile, newsletter_component, checkout or other
export const unsubscribeFromNewsletter = (
    accessToken,
    source = "profile"
) => {
    return newsletterRequest(
        "/unsubscribe",
        "POST",
        accessToken,
        {
            source,
        }
    );
};

// Admin: get subscriber count
export const getNewsletterSubscriberCount = (accessToken) => {
    return newsletterRequest(
        "/subscribers/count",
        "GET",
        accessToken
    );
};

// Admin: send newsletter
export const sendNewsletter = (
    accessToken,
    subject,
    message
) => {
    return newsletterRequest(
        "/send",
        "POST",
        accessToken,
        {
            subject,
            message,
        }
    );
};
