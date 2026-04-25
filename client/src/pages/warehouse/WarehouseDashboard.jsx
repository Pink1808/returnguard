import { useEffect, useState } from "react"; // import hooks
import Layout from "../../components/common/Layout"; // shared layout
import ReturnTable from "../../components/returns/ReturnTable"; // return table
import ReturnDetailsModal from "../../components/returns/ReturnDetailsModal"; // details modal
import api from "../../services/api"; // api helper

const WarehouseDashboard = () => {
  const [items, setItems] = useState([]); // assigned approved returns
  const [viewingItem, setViewingItem] = useState(null); // selected item for details modal

  const loadAssigned = async () => {
    try {
      const { data } = await api.get("/returns/warehouse/assigned"); // load approved assigned returns
      setItems(data); // save them in state
    } catch {
      alert("Could not load assigned returns.");
    }
  };

  useEffect(() => {
    loadAssigned(); // load on page open
  }, []);

  return (
    <Layout>
      <div className="space-y-8">
        {/* hero section */}
        <section className="app-card lift-hover p-6 md:p-8">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-red-400">
            Warehouse operations
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-white md:text-4xl">
            Handle approved returns assigned to warehouse workflow.
          </h1>
          <p className="mt-3 max-w-3xl text-zinc-400">
            View approved return assignments, check routing details, and inspect evidence before reverse logistics processing.
          </p>
        </section>

        {/* warehouse stat cards */}
        <section className="grid gap-4 md:grid-cols-3">
          <div className="app-card lift-hover p-6">
            <p className="text-sm text-zinc-400">Assigned Returns</p>
            <p className="mt-3 text-4xl font-bold text-white">{items.length}</p>
          </div>

          <div className="app-card lift-hover p-6">
            <p className="text-sm text-zinc-400">Approved Items</p>
            <p className="mt-3 text-4xl font-bold text-emerald-400">
              {items.filter((item) => item.status === "Approved").length}
            </p>
          </div>

          <div className="app-card lift-hover p-6">
            <p className="text-sm text-zinc-400">Assigned Warehouses</p>
            <p className="mt-3 text-4xl font-bold text-red-400">
              {new Set(items.map((item) => item.assignedWarehouse?.name).filter(Boolean)).size}
            </p>
          </div>
        </section>

        {/* assigned returns section */}
        <section className="app-card p-6">
          <div className="mb-5">
            <h2 className="text-2xl font-bold text-white">Assigned Approved Returns</h2>
            <p className="text-zinc-400">
              Only approved returns routed to warehouse operations are shown here.
            </p>
          </div>

          <ReturnTable items={items} mode="warehouse" onView={setViewingItem} />
        </section>
      </div>

      <ReturnDetailsModal item={viewingItem} onClose={() => setViewingItem(null)} />
    </Layout>
  );
};

export default WarehouseDashboard; // export dashboard