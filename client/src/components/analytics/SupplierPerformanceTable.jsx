// FILE LOCATION: client/src/components/analytics/SupplierPerformanceTable.jsx
// Supplier Performance Tracker with SUPPLIER-SIDE risk score + Recharts graph.
//
// Backend (analytics.controller.getSupplierPerformance) now computes a 0-100
// supplierRiskScore blending rejection rate, avg customer risk, and volume.
// We render both a readable table and a bar chart so high-risk vendors jump
// out visually — this is the required "at least one visualisation graph".

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api from "../../services/api";

const levelColour = (level) => {
  if (level === "High") return "#ef4444"; // red-500
  if (level === "Medium") return "#f59e0b"; // amber-500
  return "#10b981"; // emerald-500
};

const SupplierPerformanceTable = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadSuppliers = async () => {
    try {
      const { data } = await api.get("/analytics/suppliers/performance");
      setItems(data);
    } catch {
      alert("Could not load supplier performance.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSuppliers();
  }, []);

  // Top 8 suppliers by risk for the chart so it doesn't get crowded.
  const chartData = useMemo(
    () =>
      [...items]
        .sort((a, b) => b.supplierRiskScore - a.supplierRiskScore)
        .slice(0, 8),
    [items]
  );

  return (
    <section className="app-card p-6">
      <div className="mb-5">
        <h2 className="text-2xl font-bold text-white">
          Supplier Performance Tracker
        </h2>
        <p className="mt-2 text-zinc-400">
          Supplier-side risk blends rejection rate, average customer risk, and
          return volume into a single 0–100 score.
        </p>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-8 text-zinc-400">
          Loading supplier performance...
        </div>
      ) : !items.length ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-8 text-zinc-400">
          No supplier performance data available.
        </div>
      ) : (
        <div className="space-y-6">
          {/* -------- Recharts visualization -------- */}
          <div className="rounded-[28px] border border-zinc-800 bg-zinc-950/70 p-5">
            <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-zinc-400">
              Supplier Risk Score (0–100)
            </p>
            <ResponsiveContainer width="100%" height={320}>
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 10, left: 0, bottom: 40 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis
                  dataKey="supplierName"
                  stroke="#a1a1aa"
                  tick={{ fontSize: 12 }}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={60}
                />
                <YAxis
                  stroke="#a1a1aa"
                  domain={[0, 100]}
                  tick={{ fontSize: 12 }}
                />
                <Tooltip
                  contentStyle={{
                    background: "#18181b",
                    border: "1px solid #27272a",
                    borderRadius: 12,
                    color: "#fafafa",
                  }}
                  cursor={{ fill: "rgba(255,255,255,0.04)" }}
                />
                <Legend wrapperStyle={{ color: "#a1a1aa" }} />
                <Bar
                  dataKey="supplierRiskScore"
                  name="Risk Score"
                  radius={[8, 8, 0, 0]}
                >
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={levelColour(entry.supplierRiskLevel)}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* -------- Detail table -------- */}
          <div className="overflow-hidden rounded-[28px] border border-zinc-800 bg-zinc-950/70">
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="border-b border-zinc-800 bg-zinc-900/80">
                  <tr className="text-left text-xs uppercase tracking-[0.15em] text-zinc-500">
                    <th className="px-5 py-4 font-semibold">Supplier</th>
                    <th className="px-5 py-4 font-semibold">Risk Score</th>
                    <th className="px-5 py-4 font-semibold">Risk Level</th>
                    <th className="px-5 py-4 font-semibold">Total Returns</th>
                    <th className="px-5 py-4 font-semibold">Rejection Rate</th>
                    <th className="px-5 py-4 font-semibold">Avg Cust. Risk</th>
                    <th className="px-5 py-4 font-semibold">Approved</th>
                    <th className="px-5 py-4 font-semibold">Rejected</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => (
                    <tr
                      key={`${item.supplierName}-${idx}`}
                      className="border-b border-zinc-900 text-sm transition duration-200 hover:bg-white/[0.03]"
                    >
                      <td className="px-5 py-5 font-semibold text-white">
                        {item.supplierName || "Unknown Supplier"}
                      </td>
                      <td className="px-5 py-5 font-bold text-white">
                        {item.supplierRiskScore}
                      </td>
                      <td className="px-5 py-5">
                        <span
                          className="pill"
                          style={{
                            background: `${levelColour(item.supplierRiskLevel)}22`,
                            color: levelColour(item.supplierRiskLevel),
                          }}
                        >
                          {item.supplierRiskLevel}
                        </span>
                      </td>
                      <td className="px-5 py-5 text-zinc-300">
                        {item.totalReturns}
                      </td>
                      <td className="px-5 py-5 text-zinc-300">
                        {item.rejectionRate}%
                      </td>
                      <td className="px-5 py-5 text-zinc-300">
                        {item.averageCustomerRisk}
                      </td>
                      <td className="px-5 py-5 text-emerald-300">
                        {item.approvedCount}
                      </td>
                      <td className="px-5 py-5 text-red-300">
                        {item.rejectedCount}
                      </td>
                      <td className="px-5 py-5 text-amber-300">
                        {item.underReviewCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default SupplierPerformanceTable;
