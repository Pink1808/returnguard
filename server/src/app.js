const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const path = require("path");

const authRoutes = require("./routes/auth.routes");
const returnRoutes = require("./routes/return.routes");
const warehouseRoutes = require("./routes/warehouse.routes");
const analyticsRoutes = require("./routes/analytics.routes");
const emailRoutes = require("./routes/emailCompose.routes");

const app = express();

// Allowed origins: local dev URLs + comma-separated CLIENT_URL from env.
// Example CLIENT_URL in production: "https://returnguard.vercel.app,https://returnguard-xyz.vercel.app"
const envOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  ...envOrigins,
];

app.use(
  cors({
    origin: function (origin, callback) {
      // Allow server-to-server / curl (no Origin header) AND any whitelisted origin.
      // Also allow any *.vercel.app preview URL so PR previews don't break CORS.
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        /\.vercel\.app$/.test(new URL(origin).hostname)
      ) {
        callback(null, true);
      } else {
        callback(new Error("CORS not allowed from this origin"));
      }
    },
    credentials: true,
  })
);

// body parsers must come BEFORE any route that reads JSON payloads
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan("dev"));

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.get("/", (_, res) => {
  res.json({ message: "ReturnGuard API is running." });
});

// lightweight health endpoint used by smoke tests and uptime checks
app.get("/api/health", (_, res) => {
  res.json({ status: "ok", uptimeSec: Math.round(process.uptime()) });
});

app.use("/api/auth", authRoutes);
app.use("/api/returns", returnRoutes);
app.use("/api/warehouses", warehouseRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/emails", emailRoutes);

app.use((err, _, res, __) => {
  res.status(500).json({
    message: err.message || "Something went wrong.",
  });
});

module.exports = app;
