// services/socket.js — single shared socket.io-client instance
// Connects to the API host using the same JWT the REST API uses.
// Lazily created so guest/login pages don't open a socket they don't need.

import { io } from "socket.io-client";

// Matches the CORS origins the server whitelists. Defaults to the REST base.
const SOCKET_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

let socket = null;

// Create (or reuse) the singleton socket. Safe to call many times.
export const getSocket = () => {
  if (socket && socket.connected) return socket;

  const token = localStorage.getItem("returnguard_token");

  // Don't attempt a handshake without a token — the server will just reject it.
  if (!token) return null;

  // Reuse the prior instance if one exists but is disconnected; re-auth with current token.
  if (socket) {
    socket.auth = { token };
    if (!socket.connected) socket.connect();
    return socket;
  }

  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: 5,
    autoConnect: true,
  });

  return socket;
};

// Tear down the socket — call on logout so the server drops the session.
export const disconnectSocket = () => {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
};
