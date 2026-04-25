// FILE LOCATION: server/src/controllers/emailCompose.controller.js
// Email Integration — admin-side composer.
//
// Replaces the old Product Risk Dashboard feature. An admin types a subject
// and plain-text body, picks a recipient (either by free-form email or by
// selecting a registered user), and we dispatch via the shared email.service
// (Resend in prod, console in dev). Every attempt is persisted to EmailLog
// so the team can audit who reached out to whom.

const User = require("../models/User"); // user model for recipient autocomplete
const EmailLog = require("../models/EmailLog"); // audit log for sent emails
const { sendEmail } = require("../services/email.service"); // shared Resend sender

// Minimal HTML wrapper: keep the admin's plain-text body readable in both
// dark-mode clients and the console fallback. Preserve line breaks.
const wrapAdminHtml = ({ subject, body, senderName }) => `
<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#09090b;font-family:Inter,Arial,sans-serif;color:#e4e4e7;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#09090b;padding:32px 16px;">
      <tr>
        <td align="center">
          <table width="600" cellpadding="0" cellspacing="0" style="background:#18181b;border-radius:16px;overflow:hidden;border:1px solid #27272a;">
            <tr>
              <td style="padding:28px 32px;border-bottom:1px solid #27272a;">
                <div style="display:inline-block;background:#dc2626;color:#fff;font-weight:700;border-radius:8px;padding:6px 12px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;">ReturnGuard · Admin Message</div>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 16px 0;font-size:22px;color:#fafafa;">${subject}</h1>
                <div style="white-space:pre-wrap;color:#e4e4e7;line-height:1.6;font-size:14px;">${body
                  .replace(/&/g, "&amp;")
                  .replace(/</g, "&lt;")
                  .replace(/>/g, "&gt;")}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px;border-top:1px solid #27272a;color:#71717a;font-size:12px;">
                Sent by ${senderName || "ReturnGuard Admin"}. Reply to this email to reach the ReturnGuard team.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

// Admin composes + sends a custom email to any address (or a registered user).
const sendCustomEmail = async (req, res) => {
  try {
    const {
      recipientEmail,
      recipientUserId, // optional — lets the UI send to a User doc
      subject,
      body,
      category, // optional tag for filtering in the log view
    } = req.body || {};

    const cleanSubject = String(subject || "").trim();
    const cleanBody = String(body || "").trim();
    let finalRecipientEmail = String(recipientEmail || "").trim().toLowerCase();
    let finalRecipientName = "";
    let finalRecipientUser = null;

    // If the admin picked a registered user, pull their email + name.
    if (recipientUserId) {
      const user = await User.findById(recipientUserId).select("name email");
      if (!user) {
        return res.status(404).json({ message: "Recipient user not found." });
      }
      finalRecipientEmail = user.email.toLowerCase();
      finalRecipientName = user.name || "";
      finalRecipientUser = user._id;
    }

    if (!finalRecipientEmail) {
      return res.status(400).json({ message: "Recipient email is required." });
    }
    if (!cleanSubject) {
      return res.status(400).json({ message: "Subject is required." });
    }
    if (!cleanBody) {
      return res.status(400).json({ message: "Message body is required." });
    }

    const senderName = req.user?.name || "ReturnGuard Admin";

    const result = await sendEmail({
      to: finalRecipientEmail,
      subject: cleanSubject,
      html: wrapAdminHtml({
        subject: cleanSubject,
        body: cleanBody,
        senderName,
      }),
      text: cleanBody,
    });

    // Persist the attempt — successful OR failed — for audit purposes.
    const log = await EmailLog.create({
      recipientEmail: finalRecipientEmail,
      recipientName: finalRecipientName,
      recipientUser: finalRecipientUser,
      subject: cleanSubject,
      body: cleanBody,
      category: category || "general",
      sentBy: req.user._id,
      status: result.ok
        ? result.mode === "console"
          ? "console"
          : "sent"
        : "failed",
      providerId: result.id || "",
      errorMessage: result.ok ? "" : result.reason || "Unknown error",
    });

    if (!result.ok) {
      return res.status(502).json({
        message: "Email delivery failed. See log for details.",
        log,
      });
    }

    res.status(201).json({
      message:
        result.mode === "console"
          ? "Email not sent (RESEND_API_KEY missing). Payload logged to server console."
          : "Email sent successfully.",
      log,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// List recent emails with populated sender and (optional) recipientUser.
const listEmailLogs = async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const logs = await EmailLog.find({})
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate("sentBy", "name email")
      .populate("recipientUser", "name email");
    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Minimal recipient picker — returns active users the admin can email.
// The UI uses this as an autocomplete for "pick a registered user".
const listRecipientCandidates = async (_req, res) => {
  try {
    const users = await User.find({})
      .select("name email role")
      .sort({ name: 1 })
      .limit(200);
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  sendCustomEmail,
  listEmailLogs,
  listRecipientCandidates,
};
