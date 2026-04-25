import { useEffect, useState } from "react"; // import hooks
import api from "../../services/api"; // import api helper

const CustomerRiskProfiles = () => {
  const [items, setItems] = useState([]); // store profile rows
  const [loading, setLoading] = useState(true); // loading state

  const loadProfiles = async () => {
    try {
      const { data } = await api.get("/analytics/customers/risk-profiles"); // fetch customer risk profiles
      setItems(data); // save result
    } catch {
      alert("Could not load customer risk profiles."); // show error
    } finally {
      setLoading(false); // stop loading
    }
  };

  useEffect(() => {
    loadProfiles(); // load on mount
  }, []);

  return (
    <section className="app-card p-6">
      <div className="mb-5">
        <h2 className="text-2xl font-bold text-white">Customer Risk Profile Dashboard</h2>
        <p className="mt-2 text-zinc-400">
          Behavioral and fraud-risk overview per customer using return frequency, recent activity, and average risk patterns.
        </p>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-8 text-zinc-400">
          Loading customer risk profiles...
        </div>
      ) : !items.length ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-8 text-zinc-400">
          No customer risk profile data available.
        </div>
      ) : (
        <div className="overflow-hidden rounded-[28px] border border-zinc-800 bg-zinc-950/70">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="border-b border-zinc-800 bg-zinc-900/80">
                <tr className="text-left text-xs uppercase tracking-[0.15em] text-zinc-500">
                  <th className="px-5 py-4 font-semibold">Customer</th>
                  <th className="px-5 py-4 font-semibold">Total Returns</th>
                  <th className="px-5 py-4 font-semibold">Recent Returns</th>
                  <th className="px-5 py-4 font-semibold">Avg Risk</th>
                  <th className="px-5 py-4 font-semibold">High Risk Count</th>
                  <th className="px-5 py-4 font-semibold">Top Reason</th>
                  <th className="px-5 py-4 font-semibold">Fraud Probability</th>
                </tr>
              </thead>

              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.customerId}
                    className="border-b border-zinc-900 text-sm transition duration-200 hover:bg-white/[0.03]"
                  >
                    <td className="px-5 py-5">
                      <div className="font-semibold text-white">{item.customerName}</div>
                      <div className="mt-1 text-xs text-zinc-500">{item.customerEmail}</div>
                    </td>
                    <td className="px-5 py-5 text-zinc-300">{item.totalReturns}</td>
                    <td className="px-5 py-5 text-zinc-300">{item.recentReturns}</td>
                    <td className="px-5 py-5 text-zinc-300">{item.averageRiskScore}</td>
                    <td className="px-5 py-5 text-red-300">{item.highRiskCount}</td>
                    <td className="px-5 py-5 text-zinc-300">{item.topReason}</td>
                    <td className="px-5 py-5">
                      <span className="rounded-full bg-red-500/10 px-3 py-1 text-xs font-semibold text-red-300 ring-1 ring-red-500/20">
                        {item.fraudProbability}%
                      </span>
                    </td>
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

export default CustomerRiskProfiles; // export component