const express = require("express");
const {
  register,
  login,
  logout,
  getMe,
  updateMe,
} = require("../controllers/auth.controller");
const { protect } = require("../middleware/auth.middleware");

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.post("/logout", protect, logout);
router.get("/me", protect, getMe);
// Self-update — currently used to let a customer add/change their phone
// so they can receive SMS outcome notifications.
router.patch("/me", protect, updateMe);

module.exports = router;