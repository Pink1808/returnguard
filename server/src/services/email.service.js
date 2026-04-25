// FILE LOCATION: server/src/services/email.service.js
// ---------------------------------------------------------------------------
// Multi-provider email delivery for ReturnGuard.
//
//   Provider chain:
//     1. Resend            (fast, nice templates)
//     2. SMTP (Gmail etc.) (works for ANY recipient domain, unlike Resend
//                           sandbox which can only hit the account owner)
//     3. Console           (dev fallback — prints payload to terminal)
//
// WHY THIS CHAIN EXISTS:
//   Resend's onboarding@resend.dev sender is a sandbox — until you verify
//   your own custom domain in the Resend dashboard, Resend will REJECT any
//   recipient that isn't the email address tied to your Resend account.
//   That's why "emails fail for some domains" (e.g. @gmail, @yahoo).
//
//   To make the project actually deliver to every customer regardless of
//   their email provider, we fall back to plain SMTP (recommended: Gmail
//   with an App Password, or any other SMTP host). SMTP has no such
//   recipient-domain restriction.
//
// WHAT TO CONFIGURE IN server/.env:
//   RESEND_API_KEY=re_xxx                (optional — primary provider)
//   EMAIL_FROM=ReturnGuard <…>           (shared From header)
//
//   # Gmail SMTP fallback — fixes the "emails bounce for non-own domain" bug
//   SMTP_HOST=smtp.gmail.com
//   SMTP_PORT=465
//   SMTP_SECURE=true
//   SMTP_USER=yourgmail@gmail.com
//   SMTP_PASS=xxxx xxxx xxxx xxxx        (16-char Gmail "App Password")
//   SMTP_FROM=ReturnGuard <yourgmail@gmail.com>   (defaults to EMAIL_FROM
//                                                   if not set, but Gmail
//                                                   requires From==SMTP_USER
//                                                   for best deliverability)
// ---------------------------------------------------------------------------

const { Resend } = require("resend");

// nodemailer is loaded lazily so a missing install (e.g. on first boot
// before `npm install nodemailer`) doesn't crash the whole app.
let nodemailer = null;
try {
  nodemailer = require("nodemailer");
} catch (_) {
  console.warn(
    "[email.service] nodemailer not installed — SMTP fallback disabled. " +
      'Run: `npm install nodemailer` in the server folder to enable it.'
  );
}

// ------------- Config -------------
const RESEND_API_KEY = (process.env.RESEND_API_KEY || "").trim();
const RESEND_FROM = (
  process.env.EMAIL_FROM ||
  process.env.RESEND_FROM ||
  "ReturnGuard <onboarding@resend.dev>"
).trim();

const SMTP_HOST = (process.env.SMTP_HOST || "").trim();
const SMTP_PORT = Number(process.env.SMTP_PORT || 465);
const SMTP_SECURE =
  (process.env.SMTP_SECURE || "true").toLowerCase() !== "false";
const SMTP_USER = (process.env.SMTP_USER || "").trim();
const SMTP_PASS = (process.env.SMTP_PASS || "").trim();
// Gmail is strict — the From header must match SMTP_USER. If SMTP_FROM isn't
// explicit, we prefer SMTP_USER; otherwise we fall back to RESEND_FROM.
const SMTP_FROM = (
  process.env.SMTP_FROM ||
  (SMTP_USER ? `ReturnGuard <${SMTP_USER}>` : "") ||
  RESEND_FROM
).trim();

const isResendConfigured = !!RESEND_API_KEY;
const isSmtpConfigured =
  !!nodemailer && !!SMTP_HOST && !!SMTP_USER && !!SMTP_PASS;

// ------------- Clients (lazy) -------------
let resendClient = null;
const getResend = () => {
  if (!isResendConfigured) return null;
  if (!resendClient) resendClient = new Resend(RESEND_API_KEY);
  return resendClient;
};

let smtpTransport = null;
const getSmtp = () => {
  if (!isSmtpConfigured) return null;
  if (!smtpTransport) {
    smtpTransport = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_SECURE, // true for 465, false for 587
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
  }
  return smtpTransport;
};

// ------------- Boot log -------------
(() => {
  const resendMsg = isResendConfigured
    ? `Resend=ON (from="${RESEND_FROM}")`
    : "Resend=OFF";
  const smtpMsg = isSmtpConfigured
    ? `SMTP=ON (host=${SMTP_HOST}:${SMTP_PORT}, user=${SMTP_USER})`
    : "SMTP=OFF";
  console.log(`[email.service] ${resendMsg}  ${smtpMsg}`);
  if (!isResendConfigured && !isSmtpConfigured) {
    console.log(
      "[email.service] mode=CONSOLE  (no provider configured — emails go to terminal)"
    );
  }
})();

// ------------- Heuristic: detect when Resend rejects the recipient -------------
// These are the classic Resend "sandbox" error messages that mean:
// "we can't send to that recipient because you haven't verified a domain yet."
// If we see one, we should retry via SMTP (which has no such restriction).
const isResendRecipientBlocked = (err) => {
  if (!err) return false;
  const msg = (err.message || err?.error?.message || "").toLowerCase();
  return (
    msg.includes("you can only send testing emails to your own email") ||
    msg.includes("verify a domain") ||
    msg.includes("domain is not verified") ||
    msg.includes("not_allowed") ||
    msg.includes("validation_error") ||
    msg.includes("restricted_api_key") ||
    msg.includes("invalid `to` field")
  );
};

// ------------- Low-level SMTP send -------------
const sendViaSmtp = async ({ to, subject, html, text }) => {
  const transport = getSmtp();
  if (!transport) return { ok: false, reason: "smtp-not-configured" };

  try {
    const info = await transport.sendMail({
      from: SMTP_FROM,
      to: Array.isArray(to) ? to.join(",") : to,
      subject,
      html,
      text: text || undefined,
    });
    return { ok: true, mode: "smtp", id: info?.messageId || null };
  } catch (err) {
    console.error("[email.service] SMTP send failed:", err.message);
    return { ok: false, reason: err.message };
  }
};

// ------------- Low-level Resend send -------------
const sendViaResend = async ({ to, subject, html, text }) => {
  const client = getResend();
  if (!client) return { ok: false, reason: "resend-not-configured" };

  try {
    const { data, error } = await client.emails.send({
      from: RESEND_FROM,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      text: text || undefined,
    });
    if (error) {
      console.error("[email.service] Resend returned error:", error?.message || error);
      return {
        ok: false,
        reason: error?.message || "resend-error",
        recipientBlocked: isResendRecipientBlocked(error),
      };
    }
    return { ok: true, mode: "resend", id: data?.id || null };
  } catch (err) {
    console.error("[email.service] Resend threw:", err.message);
    return {
      ok: false,
      reason: err.message,
      recipientBlocked: isResendRecipientBlocked(err),
    };
  }
};

// ------------- Public sender — tries providers in order -------------
// Order: SMTP (if configured) → Resend → console.
//
// Why SMTP first when it is configured? Because SMTP accepts ANY recipient
// domain (gmail.com, yahoo.com, outlook.com, …) whereas Resend's sandbox
// only accepts the Resend account owner. In practice SMTP is the reliable
// delivery path for an academic project without a verified custom domain.
// If SMTP is NOT configured, we still try Resend and fall back to console.
const sendEmail = async ({ to, subject, html, text }) => {
  if (!to) return { ok: false, reason: "no-recipient" };

  // 1) If SMTP is configured, prefer it — it has no recipient-domain restriction.
  if (isSmtpConfigured) {
    const smtpResult = await sendViaSmtp({ to, subject, html, text });
    if (smtpResult.ok) return smtpResult;
    // SMTP failed — fall through to Resend as a second option.
  }

  // 2) Try Resend.
  if (isResendConfigured) {
    const resendResult = await sendViaResend({ to, subject, html, text });
    if (resendResult.ok) return resendResult;

    // If Resend rejected us for the recipient-domain reason AND we have SMTP,
    // (already tried above). Otherwise surface the error.
    if (resendResult.recipientBlocked) {
      console.warn(
        `[email.service] Resend refused recipient "${to}" (sandbox domain rule). ` +
          "Configure SMTP in server/.env (SMTP_HOST/SMTP_USER/SMTP_PASS) to fix this permanently."
      );
    }
  }

  // 3) Console fallback — never let the caller crash.
  console.log("\n[email.service] No provider delivered the email. Payload:");
  console.log(
    JSON.stringify(
      {
        to,
        from: isSmtpConfigured ? SMTP_FROM : RESEND_FROM,
        subject,
        html: html ? "<html-omitted>" : "",
        text: text || "",
      },
      null,
      2
    )
  );
  return { ok: true, mode: "console", id: null };
};

// ------------- Shared HTML skeleton -------------
const wrapHtml = ({ heading, intro, bodyHtml, ctaLabel, ctaUrl }) => `
<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#09090b;font-family:Inter,Arial,sans-serif;color:#e4e4e7;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#09090b;padding:32px 16px;">
      <tr>
        <td align="center">
          <table width="600" cellpadding="0" cellspacing="0" style="background:#18181b;border-radius:16px;overflow:hidden;border:1px solid #27272a;">
            <tr>
              <td style="padding:28px 32px;border-bottom:1px solid #27272a;">
                <div style="display:inline-block;background:#dc2626;color:#fff;font-weight:700;border-radius:8px;padding:6px 12px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;">ReturnGuard</div>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 12px 0;font-size:22px;color:#fafafa;">${heading}</h1>
                ${intro ? `<p style="margin:0 0 16px 0;color:#a1a1aa;line-height:1.5;">${intro}</p>` : ""}
                ${bodyHtml || ""}
                ${
                  ctaLabel && ctaUrl
                    ? `<p style="margin:24px 0 0 0;">
                         <a href="${ctaUrl}" style="display:inline-block;background:#dc2626;color:#fff;text-decoration:none;padding:12px 20px;border-radius:12px;font-weight:600;">${ctaLabel}</a>
                       </p>`
                    : ""
                }
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px;border-top:1px solid #27272a;color:#71717a;font-size:12px;">
                You received this email because of activity on your ReturnGuard account.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
`;

const kv = (label, value) =>
  `<tr>
     <td style="padding:8px 12px;color:#a1a1aa;border-bottom:1px solid #27272a;">${label}</td>
     <td style="padding:8px 12px;color:#fafafa;border-bottom:1px solid #27272a;">${value ?? "—"}</td>
   </tr>`;

const detailsTable = (rows) => `
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#09090b;border:1px solid #27272a;border-radius:12px;overflow:hidden;">
    ${rows}
  </table>`;

// ------------- Templates -------------

const sendReturnApprovedEmail = ({ customerEmail, customerName, returnItem, warehouseName }) =>
  sendEmail({
    to: customerEmail,
    subject: `Your return for "${returnItem.productName}" was approved`,
    html: wrapHtml({
      heading: "Return approved",
      intro: `Hi ${customerName || "there"}, good news — your return has been approved and routed for pickup.`,
      bodyHtml: detailsTable(
        kv("Product", returnItem.productName) +
          kv("SKU", returnItem.productSku || "—") +
          kv("Reason", returnItem.reason) +
          kv("Assigned Warehouse", warehouseName || "Pending assignment") +
          kv("Decision note", returnItem.decisionNote || "Approved by admin.")
      ),
    }),
    text: `Your return for "${returnItem.productName}" was approved. Warehouse: ${warehouseName || "pending"}.`,
  });

const sendReturnRejectedEmail = ({ customerEmail, customerName, returnItem }) =>
  sendEmail({
    to: customerEmail,
    subject: `Your return for "${returnItem.productName}" was not approved`,
    html: wrapHtml({
      heading: "Return not approved",
      intro: `Hi ${customerName || "there"}, we weren't able to approve your recent return request. Details are below.`,
      bodyHtml: detailsTable(
        kv("Product", returnItem.productName) +
          kv("SKU", returnItem.productSku || "—") +
          kv("Reason", returnItem.reason) +
          kv("Decision note", returnItem.decisionNote || "Rejected by admin.")
      ),
    }),
    text: `Your return for "${returnItem.productName}" was not approved. Note: ${returnItem.decisionNote || "Rejected by admin."}`,
  });

const sendHighRiskAlertEmail = ({ adminEmail, returnItem, customer }) =>
  sendEmail({
    to: adminEmail,
    subject: `⚠ High-risk return flagged — ${returnItem.productName}`,
    html: wrapHtml({
      heading: "High-risk return flagged",
      intro: "A new return has entered the system with a high risk score or weak evidence. Review it when you can.",
      bodyHtml: detailsTable(
        kv("Product", returnItem.productName) +
          kv("SKU", returnItem.productSku || "—") +
          kv("Reason", returnItem.reason) +
          kv("Customer", `${customer?.name || "Unknown"} (${customer?.email || "—"})`) +
          kv("Risk score", `${returnItem.risk?.score ?? "—"} (${returnItem.risk?.level ?? "—"})`) +
          kv("Evidence quality", returnItem.imageQuality?.score ?? "—") +
          kv("Status", returnItem.status)
      ),
    }),
    text: `High-risk return flagged: "${returnItem.productName}" — score ${returnItem.risk?.score}, level ${returnItem.risk?.level}.`,
  });

module.exports = {
  sendEmail,
  sendReturnApprovedEmail,
  sendReturnRejectedEmail,
  sendHighRiskAlertEmail,
};
