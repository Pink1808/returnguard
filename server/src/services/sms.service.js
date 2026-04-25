// FILE LOCATION: server/src/services/sms.service.js
// ---------------------------------------------------------------------------
// SMS notifications via Twilio, with a console dev fallback.
//
// WHY:
//   Replaces the old real-time Socket.IO "risk:alert" UI on the admin
//   dashboard. Admin is now notified of high-risk returns by text message
//   (cheap, attention-grabbing, works even when the admin isn't logged in).
//
// HOW:
//   - If TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN + TWILIO_FROM_NUMBER +
//     ALERT_ADMIN_PHONE are all set, we send a real SMS.
//   - Otherwise, we print the SMS payload to the server console so the
//     project still works end-to-end for development / grading.
//
// CONFIG (server/.env):
//   TWILIO_ACCOUNT_SID=ACxxxxxxxx
//   TWILIO_AUTH_TOKEN=xxxxxxxxxx
//   TWILIO_FROM_NUMBER=+1XXXXXXXXXX   (a Twilio-provisioned number)
//   ALERT_ADMIN_PHONE=+8801XXXXXXXXX  (the phone that receives alerts)
// ---------------------------------------------------------------------------

const axios = require("axios");

const TWILIO_ACCOUNT_SID = (process.env.TWILIO_ACCOUNT_SID || "").trim();
const TWILIO_AUTH_TOKEN = (process.env.TWILIO_AUTH_TOKEN || "").trim();
const TWILIO_FROM_NUMBER = (process.env.TWILIO_FROM_NUMBER || "").trim();
const ALERT_ADMIN_PHONE = (process.env.ALERT_ADMIN_PHONE || "").trim();

const isTwilioConfigured =
  !!TWILIO_ACCOUNT_SID && !!TWILIO_AUTH_TOKEN && !!TWILIO_FROM_NUMBER;

// Boot log — one line so the operator can see at a glance which mode we're in.
if (isTwilioConfigured) {
  console.log(
    `[sms.service] mode=TWILIO  from="${TWILIO_FROM_NUMBER}"  adminPhone="${
      ALERT_ADMIN_PHONE || "(not set — SMS will be skipped)"
    }"  (real SMS will be sent)`
  );
} else {
  console.log(
    "[sms.service] mode=CONSOLE  (Twilio env vars missing — SMS will be printed to terminal, not sent)"
  );
}

// ------------- low-level sender -------------
// Never throws. Returns a plain result object so the caller can keep going.
const sendSms = async ({ to, body }) => {
  if (!to) return { ok: false, reason: "no-recipient" };
  if (!body) return { ok: false, reason: "no-body" };

  // Dev fallback
  if (!isTwilioConfigured) {
    console.log("\n[sms.service] (dev) Twilio not configured — SMS NOT sent. Payload:");
    console.log(JSON.stringify({ to, from: TWILIO_FROM_NUMBER || "(unset)", body }, null, 2));
    return { ok: true, mode: "console", id: null };
  }

  try {
    const url = `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`;
    const params = new URLSearchParams();
    params.append("From", TWILIO_FROM_NUMBER);
    params.append("To", to);
    params.append("Body", body);

    const { data } = await axios.post(url, params, {
      auth: { username: TWILIO_ACCOUNT_SID, password: TWILIO_AUTH_TOKEN },
      timeout: 15000,
    });

    return { ok: true, mode: "twilio", id: data?.sid || null };
  } catch (err) {
    const msg = err.response?.data?.message || err.message;
    console.error("[sms.service] Twilio send failed:", msg);
    return { ok: false, reason: msg };
  }
};

// ------------- templates -------------

// Admin: high-risk return alert. Fires when a new return hits the risk
// threshold defined in return.controller.js.
const sendHighRiskAlertSms = ({ returnItem, customer }) => {
  if (!ALERT_ADMIN_PHONE) {
    console.warn("[sms.service] ALERT_ADMIN_PHONE not set — skipping risk SMS.");
    return Promise.resolve({ ok: false, reason: "no-admin-phone" });
  }

  const lines = [
    `ReturnGuard alert`,
    `Product: ${returnItem.productName}${returnItem.productSku ? ` (${returnItem.productSku})` : ""}`,
    `Reason: ${returnItem.reason}`,
    `Risk: ${returnItem.risk?.score ?? "?"} / ${returnItem.risk?.level ?? "?"}`,
    customer?.name ? `By: ${customer.name} <${customer.email || "?"}>` : null,
    `Status: ${returnItem.status}`,
  ].filter(Boolean);

  return sendSms({
    to: ALERT_ADMIN_PHONE,
    body: lines.join("\n"),
  });
};

// Customer: return approved. Auto-generated — the admin does NOT type anything.
// The decisionNote is only appended if it exists and isn't the default boilerplate.
const sendReturnApprovedSms = ({ customerPhone, customerName, returnItem, warehouseName }) => {
  if (!customerPhone) {
    return Promise.resolve({ ok: false, reason: "no-customer-phone" });
  }

  const productLabel = returnItem.productSku
    ? `${returnItem.productName} (${returnItem.productSku})`
    : returnItem.productName;

  const lines = [
    `ReturnGuard: return APPROVED`,
    `Hi ${customerName || "there"},`,
    `Your return for "${productLabel}" has been approved.`,
    warehouseName ? `Pickup warehouse: ${warehouseName}.` : null,
    `We'll follow up with pickup details shortly.`,
  ].filter(Boolean);

  return sendSms({
    to: customerPhone,
    body: lines.join(" "),
  });
};

// Customer: return rejected. Auto-generated — the admin does NOT type anything.
const sendReturnRejectedSms = ({ customerPhone, customerName, returnItem }) => {
  if (!customerPhone) {
    return Promise.resolve({ ok: false, reason: "no-customer-phone" });
  }

  const productLabel = returnItem.productSku
    ? `${returnItem.productName} (${returnItem.productSku})`
    : returnItem.productName;

  // Keep the rejection SMS short and neutral — no room to type custom text.
  const lines = [
    `ReturnGuard: return NOT APPROVED`,
    `Hi ${customerName || "there"},`,
    `Your return for "${productLabel}" was not approved.`,
    `Log in to your dashboard for details.`,
  ];

  return sendSms({
    to: customerPhone,
    body: lines.join(" "),
  });
};

module.exports = {
  sendSms,
  sendHighRiskAlertSms,
  sendReturnApprovedSms,
  sendReturnRejectedSms,
  isTwilioConfigured,
};
