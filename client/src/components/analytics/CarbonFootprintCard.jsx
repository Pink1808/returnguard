import { useEffect, useState } from "react"; // import hooks
import api from "../../services/api"; // import api helper

const CarbonFootprintCard = () => {
  const [data, setData] = useState(null); // store carbon data
  const [loading, setLoading] = useState(true); // loading state

  const loadData = async () => {
    try {
      const response = await api.get("/analytics/returns/carbon-footprint"); // fetch carbon estimate
      setData(response.data); // save result
    } catch {
      alert("Could not load carbon footprint estimate."); // show error
    } finally {
      setLoading(false); // stop loading
    }
  };

  useEffect(() => {
    loadData(); // load on mount
  }, []);

  if (loading) {
    return (
      <section className="app-card p-6">
        <p className="text-zinc-400">Loading carbon footprint estimate...</p>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="app-card p-6">
        <p className="text-zinc-400">No carbon footprint data available.</p>
      </section>
    );
  }

  return (
    <section className="app-card p-6">
      <div className="mb-5">
        <h2 className="text-2xl font-bold text-white">Carbon Footprint Estimator</h2>
        <p className="mt-2 text-zinc-400">
          Estimated CO₂ impact based on routed distance, product weight, and a simplified emission factor.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-5">
          <p className="text-sm text-zinc-400">Approved Returns</p>
          <p className="mt-3 text-3xl font-bold text-white">{data.approvedReturns}</p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-5">
          <p className="text-sm text-zinc-400">Total Distance</p>
          <p className="mt-3 text-3xl font-bold text-white">{data.totalDistanceKm} km</p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-5">
          <p className="text-sm text-zinc-400">Total Weight</p>
          <p className="mt-3 text-3xl font-bold text-white">{data.totalWeightKg} kg</p>
        </div>

        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-5">
          <p className="text-sm text-emerald-200">Estimated CO₂</p>
          <p className="mt-3 text-3xl font-bold text-emerald-300">{data.totalCarbonKg} kg</p>
        </div>
      </div>
    </section>
  );
};

export default CarbonFootprintCard; // export component