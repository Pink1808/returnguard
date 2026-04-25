import { createContext, useContext, useEffect, useState } from "react";
import api from "../services/api";
import { disconnectSocket } from "../services/socket";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const login = async (payload) => {
    const { data } = await api.post("/auth/login", payload);
    localStorage.setItem("returnguard_token", data.token);
    setUser(data.user);
    return data;
  };

  const register = async (payload) => {
    const { data } = await api.post("/auth/register", payload);
    localStorage.setItem("returnguard_token", data.token);
    setUser(data.user);
    return data;
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {}
    // drop the live socket before clearing the token so the server sees a clean close
    disconnectSocket();
    localStorage.removeItem("returnguard_token");
    setUser(null);
  };

  const fetchMe = async () => {
    try {
      const token = localStorage.getItem("returnguard_token");
      if (!token) {
        setLoading(false);
        return;
      }

      const { data } = await api.get("/auth/me");
      setUser(data);
    } catch {
      localStorage.removeItem("returnguard_token");
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMe();
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, fetchMe }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);