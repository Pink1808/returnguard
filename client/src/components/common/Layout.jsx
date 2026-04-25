import { Link, useLocation } from "react-router-dom"; // import routing helpers
import { useAuth } from "../../context/AuthContext"; // import auth context

const Layout = ({ children }) => { // shared app layout wrapper
  const { user, logout } = useAuth(); // get logged-in user and logout function
  const location = useLocation(); // get current route

  // role-based navigation items
  const links = {
    customer: [{ to: "/customer", label: "Customer Dashboard" }],
    admin: [
      { to: "/admin", label: "Admin Dashboard" },
      { to: "/admin/warehouses", label: "Manage Warehouses" },
    ],
    warehouse: [{ to: "/warehouse", label: "Warehouse Dashboard" }],
    "system-analyst": [],
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(239,68,68,0.12),_transparent_22%),linear-gradient(to_bottom,_#09090b,_#111827)]">
      <div className="mx-auto flex min-h-screen max-w-[1600px]">
        {/* left sidebar */}
        <aside className="hidden w-80 shrink-0 border-r border-white/10 bg-black/40 p-6 backdrop-blur-xl lg:flex lg:flex-col">
          {/* brand section */}
          <div className="glass-panel p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-600 text-lg font-bold text-white shadow-lg shadow-red-900/30">
                RG
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">ReturnGuard</h1>
                <p className="text-sm text-zinc-400">Return intelligence platform</p>
              </div>
            </div>
          </div>

          {/* navigation section */}
          <div className="mt-8">
            <p className="mb-3 px-2 text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">
              Navigation
            </p>

            <div className="space-y-2">
              {links[user?.role]?.map((item) => {
                const active = location.pathname === item.to; // check whether current link is active

                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`block rounded-2xl px-4 py-3 text-sm font-semibold transition ${
                      active
                        ? "bg-red-600 text-white shadow-lg shadow-red-900/30"
                        : "bg-zinc-900/70 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* bottom user section */}
          <div className="mt-auto">
            <div className="glass-panel p-5">
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-800 text-sm font-bold text-white">
                  {user?.name?.charAt(0)?.toUpperCase() || "U"}
                </div>

                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">{user?.name}</p>
                  <p className="truncate text-sm text-zinc-400">{user?.email}</p>
                </div>
              </div>

              <div className="mb-4">
                <span className="pill bg-red-500/15 text-red-300 ring-1 ring-red-500/30">
                  {user?.role}
                </span>
              </div>

              <button
                onClick={logout}
                className="w-full rounded-2xl bg-white/5 px-4 py-3 font-semibold text-white ring-1 ring-white/10 hover:bg-red-600"
              >
                Logout
              </button>
            </div>
          </div>
        </aside>

        {/* main page area */}
        <main className="flex-1 p-4 md:p-6 lg:p-8">
          {/* mobile brand strip */}
          <div className="mb-6 glass-panel p-4 lg:hidden">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold text-white">ReturnGuard</h1>
                <p className="text-sm text-zinc-400">{user?.role}</p>
              </div>

              <button
                onClick={logout}
                className="rounded-2xl bg-red-600 px-4 py-2 font-semibold text-white"
              >
                Logout
              </button>
            </div>
          </div>

          {children}
        </main>
      </div>
    </div>
  );
};

export default Layout; // export layout