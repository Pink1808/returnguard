const User = require("../models/User");
const generateToken = require("../utils/generateToken");

// Normalize a phone string into E.164-ish: strip spaces, dashes and parens.
// Returns "" if input is empty/invalid. We keep the normalization lenient so
// users can paste numbers in common formats ("+1 229 715 9981", "+1-229-...").
const normalizePhone = (raw) => {
  if (!raw) return "";
  const cleaned = String(raw).replace(/[\s\-()]/g, "").trim();
  if (!cleaned) return "";
  // Accept a leading + and digits only.
  if (!/^\+?\d{6,20}$/.test(cleaned)) return "";
  return cleaned.startsWith("+") ? cleaned : `+${cleaned}`;
};

const toClientUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
  phone: u.phone || "",
});

const register = async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(400).json({ message: "Email already in use." });
    }

    const user = await User.create({
      name,
      email,
      password,
      role: "customer",
      phone: normalizePhone(phone),
    });

    const token = generateToken(user._id, user.role);

    res.status(201).json({
      message: "Customer registered successfully.",
      token,
      user: toClientUser(user),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const matched = await user.comparePassword(password);
    if (!matched) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const token = generateToken(user._id, user.role);

    res.json({
      message: "Login successful.",
      token,
      user: toClientUser(user),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const logout = async (_, res) => {
  res.json({
    message: "Logout successful. Client should remove token locally.",
  });
};

const getMe = async (req, res) => {
  // req.user comes from the protect middleware — we re-shape it to the same
  // client-user shape used at register/login so the phone field is always present.
  const u = req.user || {};
  res.json({
    id: u._id || u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    phone: u.phone || "",
  });
};

// Lightweight self-update — lets an already-registered customer add or change
// their phone number from the dashboard without going through a full profile page.
const updateMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id || req.user.id);
    if (!user) return res.status(404).json({ message: "User not found." });

    if (req.body.phone !== undefined) {
      user.phone = normalizePhone(req.body.phone);
    }
    if (req.body.name !== undefined && req.body.name.trim()) {
      user.name = req.body.name.trim();
    }

    await user.save();

    res.json({
      message: "Profile updated.",
      user: toClientUser(user),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  register,
  login,
  logout,
  getMe,
  updateMe,
};
