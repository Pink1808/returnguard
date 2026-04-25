// FILE LOCATION: server/src/routes/emailCompose.routes.js
// Routes for the admin Email Integration composer.
// All endpoints are admin-only.

const express = require("express");
const {
  sendCustomEmail,
  listEmailLogs,
  listRecipientCandidates,
} = require("../controllers/emailCompose.controller");
const { protect } = require("../middleware/auth.middleware");
const allowRoles = require("../middleware/role.middleware");

const router = express.Router();

// POST /api/emails/send — compose + send a new email
router.post("/send", protect, allowRoles("admin"), sendCustomEmail);

// GET /api/emails/logs — recent sent-email history
router.get("/logs", protect, allowRoles("admin"), listEmailLogs);

// GET /api/emails/recipients — pick from registered users
router.get("/recipients", protect, allowRoles("admin"), listRecipientCandidates);

module.exports = router;
