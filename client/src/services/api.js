import axios from "axios";

// Same base URL used by socket.io-client; api paths live under /api
const API_HOST = import.meta.env.VITE_API_URL || "http://localhost:5000";

const api = axios.create({
  baseURL: `${API_HOST}/api`,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("returnguard_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;