// LiveRiskAlerts — subscribes to the 'risk:alert' Socket.IO event and
// renders a stacked, dismissible card list on the admin dashboard.
// Newest alerts appear at the top. Up to 20 are kept in memory.

import { useEffect, useState } from "react";
import { getSocket } from "../../services/socket";

const MAX_ALERTS = 20;

const riskPillClass = (level) => {
  if (level === "High") return "bg-red-500/15 text-red-300 ring-1 ring-red-500/30";
  if (level === "Medium") return "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30";
  return "bg-zinc-700/30 text-zinc-300 ring-1 ring-zinc-600/30";
};

const formatTime = (iso) => {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return "";
  }
};

const LiveRiskAlerts = () => {
  const [alerts, setAlerts] = useState([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const handleConnect = () => setConnected(true);
    const handleDisconnect = () => setConnected(false);
    const handleRiskAlert = (payload) => {
      setAlerts((prev) => {
        const next = [{ ...payload, receivedAt: new Date().toISOString() }, ...prev];
        return next.slice(0, MAX_ALERTS);
      });
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("risk:alert", handleRiskAlert);

    // Reflect current state immediately if already connected
    if (socket.connected) setConnected(true);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("risk:alert", handleRiskAlert);
    };
  }, []);

  const dismiss = (id) => setAlerts((prev) => prev.filter((a) => a.id !== id));
  const clearAll = () => setAlerts([]);

  return (
    <section className="app-card p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white">Real-Time Risk Alerts</h2>
          <p className="mt-2 text-zinc-400">
            Live-stream of risky return submissions as they arrive. Dismiss items once reviewed.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
              connected
                ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20"
                : "bg-zinc-800 text-zinc-400 ring-zinc-700"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-400" : "bg-zinc-500"}`}
            />
            {connected ? "Live" : "Offline"}
          </span>

          {alerts.length > 0 && (
            <button
              onClick={clearAll}
              className="rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 ring-1 ring-zinc-700 hover:bg-zinc-700"
            >
              Clear all
            </button>
          )}
        </div>
      </div>

      {!alerts.length ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-8 text-center text-zinc-400">
          {connected
            ? "No risk alerts yet. Suspicious submissions will appear here instantly."
            : "Waiting for a live connection to the server..."}
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map((alert) => (
            <div
              key={`${alert.id}-${alert.receivedAt}`}
              className="rounded-2xl border border-red-500/20 bg-red-500/[0.04] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">
                      {alert.productName}
                    </span>
                    {alert.productSku && (
                      <span className="text-xs text-zinc-500">
                        ({alert.productSku})
                      </span>
                    )}
                    <span className={`pill ${riskPillClass(alert.risk?.level)}`}>
                      Risk {alert.risk?.score ?? "?"} · {alert.risk?.level ?? "?"}
                    </span>
                    <span className="pill bg-zinc-800 text-zinc-300">{alert.status}</span>
                  </div>

                  <p className="mt-2 text-sm text-zinc-400">
                    Reason: <span className="text-zinc-200">{alert.reason}</span>
                    {alert.customer && (
                      <>
                        {" · Customer: "}
                        <span className="text-zinc-200">
                          {alert.customer.name}
                        </span>
                        <span className="text-zinc-500"> ({alert.customer.email})</span>
                      </>
                    )}
                  </p>

                  {Array.isArray(alert.risk?.factors) && alert.risk.factors.length > 0 && (
                    <p className="mt-1 text-xs text-zinc-500">
                      Factors: {alert.risk.factors.join(" · ")}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3 text-right">
                  <span className="text-xs text-zinc-500">
                    {formatTime(alert.receivedAt)}
                  </span>
                  <button
                    onClick={() => dismiss(alert.id)}
                    className="rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-zinc-300 ring-1 ring-zinc-700 hover:bg-zinc-700"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export default LiveRiskAlerts;
