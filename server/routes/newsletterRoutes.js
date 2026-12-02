
import express from "express";

import {
    protect,
    admin,
} from "../middleware/authMiddleware.js";

import {
    subscribeToNewsletter,
    unsubscribeFromNewsletter,
    unsubscribeFromNewsletterByToken,
    getNewsletterSubscriberCount,
    getNewsletterSubscribers,
    sendNewsletter,
} from "../controllers/newsletterController.js";

const router = express.Router();

// =====================================================
// MEMBER NEWSLETTER PREFERENCES
// =====================================================

// POST /api/newsletter/subscribe
router.post(
    "/subscribe",
    protect,
    subscribeToNewsletter
);

// POST /api/newsletter/unsubscribe
router.post(
    "/unsubscribe",
    protect,
    unsubscribeFromNewsletter
);

// =====================================================
// PUBLIC NEWSLETTER UNSUBSCRIBE
// Does not require login
// =====================================================

// POST /api/newsletter/unsubscribe/token
router.post(
    "/unsubscribe/token",
    unsubscribeFromNewsletterByToken
);

// =====================================================
// ADMIN NEWSLETTER
// =====================================================

// GET /api/newsletter/subscribers/count
router.get(
    "/subscribers/count",
    protect,
    admin,
    getNewsletterSubscriberCount
);

// GET /api/newsletter/subscribers
router.get(
    "/subscribers",
    protect,
    admin,
    getNewsletterSubscribers
);

// POST /api/newsletter/send
router.post(
    "/send",
    protect,
    admin,
    sendNewsletter
);

export default router;
