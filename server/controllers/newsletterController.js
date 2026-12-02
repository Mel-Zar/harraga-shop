
import User from "../models/User.js";
import { sendNewsletterEmail } from "../services/emailService.js";
import crypto from "crypto";

// =====================================================
// NEWSLETTER CONSENT SOURCE
// =====================================================

const allowedNewsletterSources = [
    "register",
    "profile",
    "newsletter_component",
    "checkout",
    "other",
];

const getNewsletterSource = (req) => {
    const source =
        typeof req.body?.source === "string"
            ? req.body.source.trim().toLowerCase()
            : "profile";

    if (!allowedNewsletterSources.includes(source)) {
        return null;
    }

    return source;
};

// =====================================================
// NEWSLETTER UNSUBSCRIBE TOKEN HELPERS
// =====================================================

// Create a random token for the unsubscribe link.
const createUnsubscribeToken = () => {
    return crypto.randomBytes(32).toString("hex");
};

// Store only a hash of the token in MongoDB.
const hashUnsubscribeToken = (token) => {
    return crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");
};

// Create the unsubscribe URL used in newsletter emails.
const createUnsubscribeUrl = (token) => {
    const frontendUrl =
        process.env.FRONTEND_URL?.trim() ||
        process.env.CLIENT_URL?.trim() ||
        "http://localhost:5173";

    const baseUrl = frontendUrl.replace(/\/+$/, "");

    return `${baseUrl}/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
};

// =====================================================
// NEWSLETTER SUBSCRIPTION
// =====================================================

export const subscribeToNewsletter = async (req, res) => {
    try {
        const user = await User.findById(req.user.id);

        if (!user) {
            return res.status(404).json({
                message: "User not found.",
            });
        }

        const source = getNewsletterSource(req);

        if (!source) {
            return res.status(400).json({
                message: "Invalid newsletter consent source.",
            });
        }

        // Only record a new consent when the user is not
        // already subscribed.
        if (!user.newsletterSubscribed) {
            const consentDate = new Date();

            user.newsletterSubscribed = true;
            user.newsletterSubscribedAt = consentDate;
            user.newsletterConsentSource = source;

            // Clear the latest unsubscribe information
            // because the user has subscribed again.
            user.newsletterUnsubscribedAt = undefined;
            user.newsletterUnsubscribedSource = undefined;

            // Add this consent to the history.
            user.newsletterConsentHistory.push({
                status: "subscribed",
                timestamp: consentDate,
                source,
            });

            // Remove old unsubscribe tokens when subscribing again.
            user.newsletterUnsubscribeTokens = [];

            await user.save();
        }

        return res.status(200).json({
            message: "You are subscribed to the newsletter.",
            newsletterSubscribed: true,
            newsletterSubscribedAt: user.newsletterSubscribedAt,
            newsletterConsentSource: user.newsletterConsentSource,
        });
    } catch (error) {
        console.error("NEWSLETTER SUBSCRIBE ERROR:", error);

        return res.status(500).json({
            message: "Failed to subscribe to the newsletter.",
        });
    }
};

// =====================================================
// NEWSLETTER UNSUBSCRIPTION
// Logged-in user
// =====================================================

export const unsubscribeFromNewsletter = async (req, res) => {
    try {
        const user = await User.findById(req.user.id);

        if (!user) {
            return res.status(404).json({
                message: "User not found.",
            });
        }

        const source = getNewsletterSource(req);

        if (!source) {
            return res.status(400).json({
                message: "Invalid newsletter consent source.",
            });
        }

        // Only record an unsubscribe when the user
        // is currently subscribed.
        if (user.newsletterSubscribed) {
            const unsubscribeDate = new Date();

            user.newsletterSubscribed = false;

            // Keep newsletterSubscribedAt and
            // newsletterConsentSource as the record
            // of the latest consent.
            user.newsletterUnsubscribedAt = unsubscribeDate;
            user.newsletterUnsubscribedSource = source;

            // Add the unsubscribe event to the history.
            user.newsletterConsentHistory.push({
                status: "unsubscribed",
                timestamp: unsubscribeDate,
                source,
            });

            // Invalidate all unsubscribe links.
            user.newsletterUnsubscribeTokens = [];

            await user.save();
        }

        return res.status(200).json({
            message: "You have unsubscribed from the newsletter.",
            newsletterSubscribed: false,
            newsletterUnsubscribedAt: user.newsletterUnsubscribedAt,
            newsletterUnsubscribedSource:
                user.newsletterUnsubscribedSource,
        });
    } catch (error) {
        console.error("NEWSLETTER UNSUBSCRIBE ERROR:", error);

        return res.status(500).json({
            message: "Failed to unsubscribe from the newsletter.",
        });
    }
};

// =====================================================
// NEWSLETTER UNSUBSCRIPTION BY EMAIL TOKEN
// Public endpoint - does not require login
// =====================================================

export const unsubscribeFromNewsletterByToken = async (req, res) => {
    try {
        const token =
            typeof req.body?.token === "string"
                ? req.body.token.trim()
                : typeof req.query?.token === "string"
                    ? req.query.token.trim()
                    : "";

        if (!token || token.length > 200) {
            return res.status(400).json({
                message: "Invalid or missing unsubscribe token.",
            });
        }

        const tokenHash = hashUnsubscribeToken(token);

        const user = await User.findOne({
            "newsletterUnsubscribeTokens.tokenHash": tokenHash,
        }).select("+newsletterUnsubscribeTokens");

        if (!user) {
            return res.status(400).json({
                message: "This unsubscribe link is invalid or has already been used.",
            });
        }

        if (user.newsletterSubscribed) {
            const unsubscribeDate = new Date();

            user.newsletterSubscribed = false;
            user.newsletterUnsubscribedAt = unsubscribeDate;
            user.newsletterUnsubscribedSource = "newsletter_component";

            user.newsletterConsentHistory.push({
                status: "unsubscribed",
                timestamp: unsubscribeDate,
                source: "newsletter_component",
            });
        }

        // Invalidate all previously generated unsubscribe links.
        user.newsletterUnsubscribeTokens = [];

        await user.save();

        return res.status(200).json({
            message: "You have successfully unsubscribed from the newsletter.",
            newsletterSubscribed: false,
        });
    } catch (error) {
        console.error(
            "NEWSLETTER TOKEN UNSUBSCRIBE ERROR:",
            error
        );

        return res.status(500).json({
            message: "Failed to unsubscribe from the newsletter.",
        });
    }
};

// =====================================================
// ADMIN: SUBSCRIBER COUNT
// =====================================================

export const getNewsletterSubscriberCount = async (req, res) => {
    try {
        const count = await User.countDocuments({
            newsletterSubscribed: true,
            isVerified: true,
            email: {
                $exists: true,
                $ne: "",
            },
        });

        return res.status(200).json({
            count,
        });
    } catch (error) {
        console.error("NEWSLETTER COUNT ERROR:", error);

        return res.status(500).json({
            message: "Failed to fetch newsletter subscriber count.",
        });
    }
};

// =====================================================
// ADMIN: GET NEWSLETTER SUBSCRIBERS
// =====================================================

export const getNewsletterSubscribers = async (req, res) => {
    try {
        const subscribers = await User.find({
            newsletterSubscribed: true,
            isVerified: true,
            email: {
                $exists: true,
                $ne: "",
            },
        })
            .select(
                "_id email newsletterSubscribedAt newsletterConsentSource"
            )
            .sort({ newsletterSubscribedAt: -1 })
            .lean();

        return res.status(200).json({
            count: subscribers.length,
            subscribers,
        });
    } catch (error) {
        console.error("GET NEWSLETTER SUBSCRIBERS ERROR:", error);

        return res.status(500).json({
            message: "Failed to fetch newsletter subscribers.",
        });
    }
};

// =====================================================
// ADMIN: SEND NEWSLETTER
// =====================================================

export const sendNewsletter = async (req, res) => {
    try {
        const subject =
            typeof req.body.subject === "string"
                ? req.body.subject.trim()
                : "";

        const message =
            typeof req.body.message === "string"
                ? req.body.message.trim()
                : "";

        if (!subject || !message) {
            return res.status(400).json({
                message: "Subject and message are required.",
            });
        }

        if (subject.length > 150) {
            return res.status(400).json({
                message: "Subject must be 150 characters or less.",
            });
        }

        if (message.length > 20000) {
            return res.status(400).json({
                message: "Message must be 20,000 characters or less.",
            });
        }

        const subscribers = await User.find({
            newsletterSubscribed: true,
            isVerified: true,
            email: {
                $exists: true,
                $ne: "",
            },
        })
            .select("_id email")
            .lean();

        if (subscribers.length === 0) {
            return res.status(400).json({
                message: "There are no verified newsletter subscribers.",
                total: 0,
                sent: 0,
                failed: 0,
            });
        }

        let sent = 0;
        let failed = 0;

        // Send individually so subscriber email addresses are never
        // exposed to other recipients in a shared recipient list.
        for (const subscriber of subscribers) {
            try {
                // Reload the user so we can store their token.
                const user = await User.findById(subscriber._id)
                    .select("+newsletterUnsubscribeTokens");

                if (!user || !user.newsletterSubscribed) {
                    failed += 1;
                    continue;
                }

                // Create a unique token for this subscriber and email.
                const unsubscribeToken = createUnsubscribeToken();
                const tokenHash = hashUnsubscribeToken(unsubscribeToken);

                // Store the hash, never the raw token.
                user.newsletterUnsubscribeTokens.push({
                    tokenHash,
                    createdAt: new Date(),
                });

                await user.save();

                const unsubscribeUrl =
                    createUnsubscribeUrl(unsubscribeToken);

                const result = await sendNewsletterEmail({
                    to: user.email,
                    subject,
                    message,
                    unsubscribeUrl,
                });

                if (result.success) {
                    sent += 1;
                } else {
                    failed += 1;
                }
            } catch (subscriberError) {
                console.error(
                    "NEWSLETTER EMAIL FAILED FOR SUBSCRIBER:",
                    subscriber._id,
                    subscriberError
                );

                failed += 1;
            }
        }

        return res.status(200).json({
            message:
                failed === 0
                    ? "Newsletter sent successfully."
                    : "Newsletter sending finished with some failed emails.",
            total: subscribers.length,
            sent,
            failed,
        });
    } catch (error) {
        console.error("SEND NEWSLETTER ERROR:", error);

        return res.status(500).json({
            message: "Failed to send newsletter.",
        });
    }
};
