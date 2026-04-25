import { useEffect, useState } from "react"; // import hooks
import api from "../../services/api"; // import api helper

const ReturnCostImpactCard = () => {
  const [data, setData] = useState(null); // store cost impact data
  const [loading, setLoading] = useState(true); // loading state

  const loadCostImpact = async () => {
    try {
      const response = await api.get("/analytics/returns/cost-impact"); // fetch cost impact data
      setData(response.data); // save response
    } catch {
      alert("Could not load return cost impact."); // show error
    } finally {
      setLoading(false); // stop loading
    }
  };

  useEffect(() => {
    loadCostImpact(); // load on mount
  }, []);

  if (loading) {
    return (
      <section className="app-card p-6">
        <p className="text-zinc-400">Loading return cost impact...</p>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="app-card p-6">
        <p className="text-zinc-400">No return cost impact data available.</p>
      </section>
    );
  }

  return (
    <section className="app-card p-6">
      <div className="mb-5">
        <h2 className="text-2xl font-bold text-white">Return Cost Impact Calculator</h2>
        <p className="mt-2 text-zinc-400">
          Estimated financial losses from shipping, processing, and refund exposure across return activity.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-5">
          <p className="text-sm text-zinc-400">Shipping Loss</p>
          <p className="mt-3 text-3xl font-bold text-white">{data.totalShippingLoss}</p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-5">
          <p className="text-sm text-zinc-400">Processing Loss</p>
          <p className="mt-3 text-3xl font-bold text-white">{data.totalProcessingLoss}</p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-5">
          <p className="text-sm text-zinc-400">Refund Exposure</p>
          <p className="mt-3 text-3xl font-bold text-white">{data.totalRefundLoss}</p>
        </div>

        <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-5">
          <p className="text-sm text-red-200">Total Return Cost</p>
          <p className="mt-3 text-3xl font-bold text-red-300">{data.totalReturnCost}</p>
        </div>
      </div>
    </section>
  );
};

export default ReturnCostImpactCard; // export component