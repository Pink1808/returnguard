import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

const RegisterPage = () => {
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    // Optional phone for SMS outcome notifications (approved / rejected).
    // Stored as typed — the backend normalizes to E.164 before saving.
    phone: "",
  });

  const { register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await register(form);
      navigate("/customer");
    } catch (error) {
      alert(error.response?.data?.message || "Registration failed.");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-bold">Customer Registration</h1>
        <p className="mt-2 text-slate-500">Create an account to submit return requests</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <input
            placeholder="Full name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
          <input
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
          {/* Phone is OPTIONAL but strongly encouraged — it's how we send the
              customer an auto-generated SMS when their return is approved or
              rejected. Expected format is E.164 (country code + number). */}
          <input
            type="tel"
            placeholder="Mobile number (e.g. +8801712345678)"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            autoComplete="tel"
          />
          <p className="-mt-2 text-xs text-slate-500">
            Optional. Used to text you an automatic confirmation when your
            return is approved or rejected. Include country code (e.g.{" "}
            <span className="font-mono">+8801712345678</span>).
          </p>
          <input
            type="password"
            placeholder="Password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
          />

          <button className="w-full rounded-2xl bg-slate-900 px-4 py-3 font-semibold text-white hover:bg-black">
            Register
          </button>
        </form>

        <p className="mt-4 text-sm text-slate-600">
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-slate-900">
            Login
          </Link>
        </p>
      </div>
    </div>
  );
};

export default RegisterPage;
