import { useState } from "react"; // import state hook
import { useNavigate, Link } from "react-router-dom"; // import router helpers
import { useAuth } from "../../context/AuthContext"; // import auth context

const LoginPage = () => {
  const [form, setForm] = useState({ email: "", password: "" }); // login form state
  const { login } = useAuth(); // get login function
  const navigate = useNavigate(); // page redirect helper

  const handleSubmit = async (e) => {
    e.preventDefault(); // stop page refresh

    try {
      const { user } = await login(form); // call login API through context

      if (user.role === "admin") navigate("/admin"); // redirect admin
      else if (user.role === "warehouse") navigate("/warehouse"); // redirect warehouse
      else navigate("/customer"); // redirect customer
    } catch (error) {
      alert(error.response?.data?.message || "Login failed."); // show error
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-black px-4">
      {/* background glow 1 */}
      <div className="absolute left-[-120px] top-[-120px] h-72 w-72 rounded-full bg-red-700/25 blur-3xl" />

      {/* background glow 2 */}
      <div className="absolute bottom-[-120px] right-[-120px] h-80 w-80 rounded-full bg-red-500/15 blur-3xl" />

      {/* main card */}
      <div className="relative z-10 grid w-full max-w-6xl overflow-hidden rounded-[32px] border border-white/10 bg-zinc-950/85 shadow-[0_20px_80px_rgba(0,0,0,0.45)] backdrop-blur-xl md:grid-cols-2">
        {/* left branding section */}
        <div className="hidden bg-[linear-gradient(180deg,rgba(127,29,29,0.9),rgba(9,9,11,0.96))] p-10 md:flex md:flex-col md:justify-between">
          <div>
            <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-xl font-bold text-white ring-1 ring-white/15">
              RG
            </div>
            <h1 className="max-w-md text-4xl font-bold leading-tight text-white">
              Return intelligence for smarter e-commerce operations.
            </h1>
            <p className="mt-4 max-w-md text-zinc-200/80">
              Review returns, track risks, and manage workflows with a cleaner professional system.
            </p>
          </div>

          <div className="grid gap-3">
            <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
              <p className="text-sm text-zinc-200/70">Role-based access</p>
              <p className="font-semibold text-white">Customer, Admin, Warehouse</p>
            </div>
            <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
              <p className="text-sm text-zinc-200/70">Workflow control</p>
              <p className="font-semibold text-white">Risk review, approvals, routing</p>
            </div>
          </div>
        </div>

        {/* right login form */}
        <div className="p-8 md:p-12">
          <div className="mx-auto max-w-md">
            <div className="mb-8">
              <p className="mb-3 text-sm font-semibold uppercase tracking-[0.25em] text-red-400">
                Welcome back
              </p>
              <h2 className="text-3xl font-bold text-white">Login to ReturnGuard</h2>
              <p className="mt-2 text-zinc-400">
                Access the correct dashboard based on your account role.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <input
                type="email"
                placeholder="Email address"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />

              <input
                type="password"
                placeholder="Password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />

              <button className="w-full rounded-2xl bg-red-600 px-4 py-3 font-semibold text-white shadow-lg shadow-red-900/20 hover:bg-red-700">
                Login
              </button>
            </form>

            <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-zinc-300">
              <p className="font-semibold text-white">Demo roles</p>
              <p className="mt-1">Admin, warehouse, and customer all use this same login form.</p>
            </div>

            <p className="mt-6 text-sm text-zinc-400">
              New customer?{" "}
              <Link to="/register" className="font-semibold text-red-400 hover:text-red-300">
                Register here
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage; // export login page