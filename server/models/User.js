import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const addressSchema = new mongoose.Schema(
    {
        id: {
            type: Number,
        },

        fullName: {
            type: String,
            trim: true,
        },

        email: {
            type: String,
            lowercase: true,
            trim: true,
            maxlength: 320,
        },

        phone: {
            type: String,
            trim: true,
        },

        street: {
            type: String,
            trim: true,
        },

        city: {
            type: String,
            trim: true,
        },

        postalCode: {
            type: String,
            trim: true,
        },

        country: {
            type: String,
            trim: true,
        },

        isDefault: {
            type: Boolean,
            default: false,
        },
    },
    { _id: false }
);

const userSchema = new mongoose.Schema(
    {
        username: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            minlength: 3,
            maxlength: 50,
        },

        firstName: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 100,
        },

        lastName: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 100,
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            maxlength: 320,
        },

        password: {
            type: String,
            required: true,
            minlength: 8,
            maxlength: 128,
        },

        address: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 500,
        },

        postalCode: {
            type: String,
            required: true,
            trim: true,
            maxlength: 20,
        },

        city: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
        },

        country: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
        },

        addresses: [addressSchema],

        isAdmin: {
            type: Boolean,
            default: false,
        },

        twoFactorEnabled: {
            type: Boolean,
            default: false,
        },

        twoFactorSecret: {
            type: String,
            default: undefined,
            select: false,
        },

        twoFactorRecoveryCodes: {
            type: [String],
            default: [],
            select: false,
        },

        twoFactorVerifiedAt: {
            type: Date,
            default: undefined,
        },

        isVerified: {
            type: Boolean,
            default: false,
        },

        // =====================================================
        // NEWSLETTER CONSENT
        // =====================================================

        // Current subscription status
        newsletterSubscribed: {
            type: Boolean,
            default: false,
        },

        // Date and time of the latest consent
        newsletterSubscribedAt: {
            type: Date,
            default: undefined,
        },

        // Where the latest consent was given
        newsletterConsentSource: {
            type: String,
            enum: [
                "register",
                "profile",
                "newsletter_component",
                "checkout",
                "other",
            ],
            default: undefined,
        },

        // Date and time of unsubscribe
        newsletterUnsubscribedAt: {
            type: Date,
            default: undefined,
        },

        // Where the user unsubscribed
        newsletterUnsubscribedSource: {
            type: String,
            enum: [
                "register",
                "profile",
                "newsletter_component",
                "checkout",
                "other",
            ],
            default: undefined,
        },

        // Consent and unsubscribe history
        newsletterConsentHistory: {
            type: [
                {
                    status: {
                        type: String,
                        enum: ["subscribed", "unsubscribed"],
                        required: true,
                    },

                    timestamp: {
                        type: Date,
                        required: true,
                        default: Date.now,
                    },

                    source: {
                        type: String,
                        enum: [
                            "register",
                            "profile",
                            "newsletter_component",
                            "checkout",
                            "other",
                        ],
                        required: true,
                    },
                },
            ],
            default: [],
        },

        // =====================================================
        // NEWSLETTER UNSUBSCRIBE TOKENS
        // Tokens are stored as hashes, not as plain text.
        // Used to create secure unsubscribe links in newsletters.
        // =====================================================

        newsletterUnsubscribeTokens: {
            type: [
                {
                    tokenHash: {
                        type: String,
                        required: true,
                    },

                    createdAt: {
                        type: Date,
                        default: Date.now,
                    },
                },
            ],
            default: [],
            select: false,
        },

        // =====================================================
        // EMAIL VERIFICATION
        // =====================================================

        emailVerificationToken: {
            type: String,
            default: undefined,
        },

        emailVerificationExpire: {
            type: Date,
            default: undefined,
        },

        // =====================================================
        // PASSWORD RESET
        // =====================================================

        resetPasswordToken: {
            type: String,
            default: undefined,
        },

        resetPasswordExpire: {
            type: Date,
            default: undefined,
        },

        // =====================================================
        // PASSWORD HISTORY
        // =====================================================

        passwordHistory: [
            {
                password: {
                    type: String,
                    required: true,
                },

                changedAt: {
                    type: Date,
                    default: Date.now,
                },
            },
        ],

        // =====================================================
        // REFRESH TOKENS
        // =====================================================

        refreshTokens: [
            {
                type: String,
            },
        ],
    },
    {
        timestamps: true,
    }
);

// =====================================================
// UNIQUE INDEXES
// These protect against duplicate accounts in MongoDB.
// =====================================================

userSchema.index(
    { username: 1 },
    { unique: true, name: "unique_username" }
);

userSchema.index(
    { email: 1 },
    { unique: true, name: "unique_email" }
);

// =====================================================
// HASH PASSWORD BEFORE SAVE
// =====================================================

userSchema.pre("save", async function () {
    if (!this.isModified("password")) {
        return;
    }

    const isAlreadyHashed =
        /^\$2[aby]\$\d{2}\$/.test(this.password);

    if (isAlreadyHashed) {
        return;
    }

    const salt = await bcrypt.genSalt(12);

    this.password = await bcrypt.hash(
        this.password,
        salt
    );
});

// =====================================================
// PASSWORD VALIDATION HELPER
// =====================================================

userSchema.methods.comparePassword = async function (
    candidatePassword
) {
    return bcrypt.compare(
        candidatePassword,
        this.password
    );
};

// =====================================================
// EXPORT USER MODEL
// =====================================================

export default mongoose.model("User", userSchema);