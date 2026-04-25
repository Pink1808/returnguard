const mongoose = require("mongoose"); // import mongoose

// Email Integration replaces the old Product Risk Dashboard.
// Every admin-composed email is persisted here so the team can audit
// what was sent, to whom, and whether Resend accepted it.
const emailLogSchema = new mongoose.Schema(
  {
    recipientEmail: {
      type: String, // destination email (can be any string)
      required: true, // must exist
      trim: true, // strip whitespace
      lowercase: true, // normalise
    },
    recipientName: {
      type: String, // optional display name
      default: "", // default empty
      trim: true, // strip whitespace
    },
    recipientUser: {
      type: mongoose.Schema.Types.ObjectId, // link to User if we have one
      ref: "User", // points to User model
      default: null, // not always a registered user
    },
    subject: {
      type: String, // email subject line
      required: true, // subject is required
      trim: true, // strip whitespace
    },
    body: {
      type: String, // plain-text body typed by the admin
      required: true, // cannot be empty
    },
    category: {
      type: String, // loose category tag for filtering
      enum: ["general", "return_update", "warning", "promotion", "other"],
      default: "general",
    },
    sentBy: {
      type: mongoose.Schema.Types.ObjectId, // admin who composed the email
      ref: "User", // points to User model
      required: true, // required for audit trail
    },
    status: {
      type: String, // delivery outcome from Resend/console
      enum: ["sent", "failed", "console"],
      default: "sent",
    },
    providerId: {
      type: String, // Resend message id (if real delivery)
      default: "",
    },
    errorMessage: {
      type: String, // populated only when status = "failed"
      default: "",
    },
  },
  { timestamps: true } // createdAt = "sent at"
);

module.exports = mongoose.model("EmailLog", emailLogSchema); // export model
