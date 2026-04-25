import { useEffect, useState } from "react"; // import hooks
import api from "../../services/api"; // import api helper

const ReturnTrendAnalytics = () => {
  const [items, setItems] = useState([]); // store trend data
  const [loading, setLoading] = useState(true); // loading state

  const loadTrends = async () => {
    try {
      const { data } = await api.get("/analytics/returns/trends"); // fetch trend analytics
      setItems(data); // save trends
    } catch {
      alert("Could not load return trend analytics."); // show error
    } finally {
      setLoading(false); // stop loading
    }
  };

  useEffect(() => {
    loadTrends(); // load on page open
  }, []);

  return (
    <section className="app-card p-6">
      <div className="mb-5">
        <h2 className="text-2xl font-bold text-white">Return Trend Analytics</h2>
        <p className="mt-2 text-zinc-400">
          Monthly return behavior including approved, rejected, under-review, and average risk trends.
        </p>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-8 text-zinc-400">
          Loading trend analytics...
        </div>
      ) : !items.length ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-8 text-zinc-400">
          No trend data available yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-[28px] border border-zinc-800 bg-zinc-950/70">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="border-b border-zinc-800 bg-zinc-900/80">
                <tr className="text-left text-xs uppercase tracking-[0.15em] text-zinc-500">
                  <th className="px-5 py-4 font-semibold">Month</th>
                  <th className="px-5 py-4 font-semibold">Total Returns</th>
                  <th className="px-5 py-4 font-semibold">Approved</th>
                  <th className="px-5 py-4 font-semibold">Rejected</th>
                  <th className="px-5 py-4 font-semibold">Under Review</th>
                  <th className="px-5 py-4 font-semibold">Avg Risk</th>
                </tr>
              </thead>

              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.label}
                    className="border-b border-zinc-900 text-sm transition duration-200 hover:bg-white/[0.03]"
                  >
                    <td className="px-5 py-5 font-semibold text-white">{item.label}</td>
                    <td className="px-5 py-5 text-zinc-300">{item.totalReturns}</td>
                    <td className="px-5 py-5 text-emerald-300">{item.approvedCount}</td>
                    <td className="px-5 py-5 text-red-300">{item.rejectedCount}</td>
                    <td className="px-5 py-5 text-amber-300">{item.underReviewCount}</td>
                    <td className="px-5 py-5 text-zinc-300">{item.avgRiskScore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};

export default ReturnTrendAnalytics; // export component