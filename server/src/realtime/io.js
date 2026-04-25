// realtime/io.js — Socket.IO setup with JWT auth and role-based rooms

const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

let ioInstance = null; // single shared Socket.IO instance for the process

// allowed browser origins for Socket.IO (mirrors Express CORS)
// Reads CLIENT_URL from env (comma-separated) so Vercel domain is accepted in prod.
const envSocketOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const SOCKET_ALLOWED_ORIGINS = [
  "http://localhost:5173",
  "http://localhost:5174",
  ...envSocketOrigins,
];

// attach Socket.IO to an existing http.Server
const initSocket = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        // Allow no-origin (server-to-server) + listed origins + any *.vercel.app preview.
        if (
          !origin ||
          SOCKET_ALLOWED_ORIGINS.includes(origin) ||
          /\.vercel\.app$/.test(new URL(origin).hostname)
        ) {
          return callback(null, true);
        }
        callback(new Error("Socket CORS not allowed from this origin"));
      },
      credentials: true,
    },
  });

  // authenticate every incoming socket with the same JWT the REST API uses
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.query?.token ||
        (socket.handshake.headers?.authorization || "").replace(/^Bearer\s+/i, "");

      if (!token) {
        return next(new Error("Socket auth failed: token missing."));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.userId).select("-password");

      if (!user) {
        return next(new Error("Socket auth failed: user not found."));
      }

      socket.user = {
        id: user._id.toString(),
        role: user.role,
        name: user.name,
        email: user.email,
      };

      next();
    } catch (error) {
      next(new Error("Socket auth failed: invalid or expired token."));
    }
  });

  // place each authenticated socket into rooms based on its role
  io.on("connection", (socket) => {
    const { role, id } = socket.user;

    // every user joins a personal room so we can target them directly
    socket.join(`user:${id}`);

    // admins join a shared 'admins' room for risk alerts
    if (role === "admin") socket.join("admins");

    // warehouse managers also benefit from an aggregate room for future use
    if (role === "warehouse") socket.join("warehouse");

    // heartbeat log (dev-friendly)
    socket.emit("connected", { ok: true, role });
  });

  ioInstance = io;
  return io;
};

// accessor for controllers/services — never throws, just returns null if not initialized
const getIo = () => ioInstance;

module.exports = { initSocket, getIo };
