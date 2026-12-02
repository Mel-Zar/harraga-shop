
import { Resend } from "resend";

console.log(
    "Resend API key loaded:",
    Boolean(process.env.RESEND_API_KEY)
);

const resend = process.env.RESEND_API_KEY
    ? new Resend(process.env.RESEND_API_KEY.trim())
    : null;

// =====================================================
// HTML ESCAPE
// =====================================================

const escapeHtml = (value = "") =>
    String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

// =====================================================
// SUPPORT EMAIL
// =====================================================

export async function sendSupportEmail(ticket) {
    const supportEmail = process.env.SUPPORT_EMAIL?.trim();
    const fromEmail = process.env.RESEND_FROM_EMAIL?.trim();

    if (!resend || !supportEmail || !fromEmail) {
        console.warn(
            "E-post ej skickad: kontrollera RESEND_API_KEY, SUPPORT_EMAIL och RESEND_FROM_EMAIL."
        );

        return false;
    }

    try {
        const { data, error } = await resend.emails.send({
            from: fromEmail,
            to: [supportEmail],
            replyTo: ticket.email,
            subject: `Kundservice: ${ticket.type} - ${ticket.subject}`,
            text: [
                "Nytt kundserviceärende från Harraga",
                "",
                `Ärendenummer: ${ticket._id}`,
                `Namn: ${ticket.name || "Ej angivet"}`,
                `E-post: ${ticket.email}`,
                `Ärendetyp: ${ticket.type}`,
                `Ordernummer: ${ticket.orderNumber || "Ej angivet"}`,
                `Ämne: ${ticket.subject}`,
                "",
                "Meddelande:",
                ticket.message,
            ].join("\n"),
        });

        if (error) {
            console.error(
                "Resend kunde inte skicka mejlet:",
                error
            );

            return false;
        }

        if (!data?.id) {
            console.warn(
                "Resend returnerade inget e-post-ID."
            );

            return false;
        }

        console.log(
            "Kundservicemejl accepterat av Resend:",
            data.id
        );

        return true;
    } catch (error) {
        console.error(
            "Fel vid e-postutskick:",
            error
        );

        return false;
    }
}

// =====================================================
// NEWSLETTER EMAIL
// =====================================================

export async function sendNewsletterEmail({
    to,
    subject,
    message,
    unsubscribeUrl,
}) {
    const fromEmail = process.env.RESEND_FROM_EMAIL?.trim();

    if (!resend || !fromEmail) {
        console.warn(
            "Nyhetsbrev ej skickat: kontrollera RESEND_API_KEY och RESEND_FROM_EMAIL."
        );

        return {
            success: false,
            error: "E-posttjänsten är inte konfigurerad.",
        };
    }

    if (!to || !subject || message === undefined || message === null) {
        return {
            success: false,
            error: "Mottagare, ämne och meddelande måste anges.",
        };
    }

    // Säkerställ att avregistreringslänken är en HTTP(S)-länk.
    let safeUnsubscribeUrl = "";

    if (unsubscribeUrl) {
        try {
            const parsedUrl = new URL(unsubscribeUrl);

            if (
                parsedUrl.protocol === "https:" ||
                parsedUrl.protocol === "http:"
            ) {
                safeUnsubscribeUrl = parsedUrl.toString();
            }
        } catch {
            safeUnsubscribeUrl = "";
        }
    }

    const safeSubject = String(subject);
    const safeMessage = escapeHtml(message).replace(/\r?\n/g, "<br>");
    const safeUrlForHtml = escapeHtml(safeUnsubscribeUrl);

    const unsubscribeHtml = safeUnsubscribeUrl
        ? `
            <hr style="margin: 28px 0; border: 0; border-top: 1px solid #e5e5e5;" />
            <p style="font-size: 12px; color: #777;">
                Du får detta meddelande eftersom du har valt att prenumerera
                på nyhetsbrev från Harraga Shop.
            </p>
            <p style="font-size: 12px;">
                <a
                    href="${safeUrlForHtml}"
                    style="color: #555; text-decoration: underline;"
                >
                    Avregistrera dig från nyhetsbrevet
                </a>
            </p>
        `
        : `
            <hr style="margin: 28px 0; border: 0; border-top: 1px solid #e5e5e5;" />
            <p style="font-size: 12px; color: #777;">
                Du får detta meddelande eftersom du har valt att prenumerera
                på nyhetsbrev från Harraga Shop.
            </p>
            <p style="font-size: 12px; color: #777;">
                Hantera din prenumeration i ditt konto.
            </p>
        `;

    const unsubscribeText = safeUnsubscribeUrl
        ? [
            "",
            "----------------------------------------",
            "Du får detta meddelande eftersom du har valt att prenumerera på nyhetsbrev från Harraga Shop.",
            "Avregistrera dig här:",
            safeUnsubscribeUrl,
        ].join("\n")
        : [
            "",
            "----------------------------------------",
            "Du får detta meddelande eftersom du har valt att prenumerera på nyhetsbrev från Harraga Shop.",
            "Hantera din prenumeration i ditt konto.",
        ].join("\n");

    try {
        const { data, error } = await resend.emails.send({
            from: fromEmail,
            to: [to],
            subject: safeSubject,

            text: `${String(message)}${unsubscribeText}`,

            html: `
                <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #222;">
                    <h2 style="margin-bottom: 20px;">Harraga Shop</h2>

                    <div>${safeMessage}</div>

                    ${unsubscribeHtml}
                </div>
            `,
        });

        if (error) {
            console.error(
                "Resend kunde inte skicka nyhetsbrevet:",
                error
            );

            return {
                success: false,
                error:
                    error.message ||
                    "Resend kunde inte skicka e-postmeddelandet.",
            };
        }

        if (!data?.id) {
            return {
                success: false,
                error: "Resend returnerade inget e-post-ID.",
            };
        }

        return {
            success: true,
            id: data.id,
        };
    } catch (error) {
        console.error(
            "Fel vid nyhetsbrevsutskick:",
            error
        );

        return {
            success: false,
            error:
                error.message ||
                "Ett fel uppstod vid e-postutskicket.",
        };
    }
}
