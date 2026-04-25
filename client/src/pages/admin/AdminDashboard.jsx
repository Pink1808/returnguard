import { useEffect, useMemo, useState } from "react"; // import hooks
import Layout from "../../components/common/Layout"; // shared layout
import ReturnTable from "../../components/returns/ReturnTable"; // returns table
import ReturnDetailsModal from "../../components/returns/ReturnDetailsModal"; // details modal
import api from "../../services/api"; // api helper
import ReturnTrendAnalytics from "../../components/analytics/ReturnTrendAnalytics";
import ReturnCostImpactCard from "../../components/analytics/ReturnCostImpactCard";
import DataExportCard from "../../components/analytics/DataExportCard";
import CarbonFootprintCard from "../../components/analytics/CarbonFootprintCard";
import SupplierPerformanceTable from "../../components/analytics/SupplierPerformanceTable";
import CustomerRiskProfiles from "../../components/analytics/CustomerRiskProfiles";
import AiSummaryCard from "../../components/analytics/AiSummaryCard";
// NOTE: LiveRiskAlerts was removed — high-risk alerts are now sent by SMS (see sms.service.js).
import EmailComposeCard from "../../components/admin/EmailComposeCard"; // replaces Product Risk Dashboard

const AdminDashboard = () => {
  const [items, setItems] = useState([]); // store admin return list
  const [reasonSummary, setReasonSummary] = useState([]); // store reason summary
  const [viewingItem, setViewingItem] = useState(null); // selected item for modal
  const [selectedCustomerHistory, setSelectedCustomerHistory] = useState([]); // selected customer history
  const [historyTitle, setHistoryTitle] = useState(""); // selected customer name

  const [filters, setFilters] = useState({
    status: "All",
    risk: "All",
    search: "",
  });

  // load admin dashboard data
  const loadData = async () => {
    try {
      const [returnsRes, summaryRes] = await Promise.all([
        api.get("/returns/admin", {
          params: {
            status: filters.status,
            risk: filters.risk,
          },
        }),
        api.get("/returns/admin/summary/reasons"),
      ]);

      setItems(returnsRes.data);
      setReasonSummary(summaryRes.data);
    } catch {
      alert("Could not load admin data.");
    }
  };

  // reload when filters change
  useEffect(() => {
    loadData();
  }, [filters.status, filters.risk]);

  // approve request
  const approve = async (id) => {
    try {
      await api.patch(`/returns/admin/${id}/approve`, {
        decisionNote: "Approved after admin review.",
      });

      loadData();
    } catch (error) {
      alert(error.response?.data?.message || "Approval failed.");
    }
  };

  // reject request
  const reject = async (id) => {
    try {
      await api.patch(`/returns/admin/${id}/reject`, {
        decisionNote: "Rejected after admin review.",
      });

      loadData();
    } catch (error) {
      alert(error.response?.data?.message || "Rejection failed.");
    }
  };

  // load customer history
  const loadCustomerHistory = async (customerId) => {
    try {
      const item = items.find((i) => i.customer?._id === customerId);
      setHistoryTitle(item?.customer?.name || "Customer");

      const { data } = await api.get(
        `/returns/admin/customer/${customerId}/history`
      );

      setSelectedCustomerHistory(data);
    } catch {
      alert("Could not load customer history.");
    }
  };

  // search filter
  const filteredItems = useMemo(() => {
    if (!filters.search.trim()) return items;

    const q = filters.search.toLowerCase();

    return items.filter((item) => {
      return (
        item.productName.toLowerCase().includes(q) ||
        (item.productSku || "").toLowerCase().includes(q) ||
        (item.customer?.name || "").toLowerCase().includes(q) ||
        (item.customer?.email || "").toLowerCase().includes(q)
      );
    });
  }, [items, filters.search]);

  // top stats
  const stats = useMemo(() => {
    return {
      total: items.length,
      highRisk: items.filter((i) => i.risk?.level === "High").length,
      approved: items.filter((i) => i.status === "Approved").length,
      rejected: items.filter((i) => i.status === "Rejected").length,
    };
  }, [items]);

  return (
    <Layout>
      <div className="space-y-8">
        {/* hero section */}
        <section className="app-card lift-hover p-6 md:p-8">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-red-400">
            Admin Operations
          </p>

          <h1 className="text-3xl font-bold tracking-tight text-white md:text-4xl">
            Review return risks and control operational decisions.
          </h1>

          <p className="mt-3 max-w-3xl text-zinc-400">
            Analyze incoming requests, inspect evidence quality, review customer
            patterns, and make approval decisions with confidence.
          </p>
        </section>

        {/* top stats cards */}
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="app-card lift-hover p-6">
            <p className="text-sm text-zinc-400">Total Returns</p>
            <p className="mt-3 text-4xl font-bold text-white">{stats.total}</p>
          </div>

          <div className="app-card lift-hover p-6">
            <p className="text-sm text-zinc-400">High Risk</p>
            <p className="mt-3 text-4xl font-bold text-red-400">
              {stats.highRisk}
            </p>
          </div>

          <div className="app-card lift-hover p-6">
            <p className="text-sm text-zinc-400">Approved</p>
            <p className="mt-3 text-4xl font-bold text-emerald-400">
              {stats.approved}
            </p>
          </div>

          <div className="app-card lift-hover p-6">
            <p className="text-sm text-zinc-400">Rejected</p>
            <p className="mt-3 text-4xl font-bold text-amber-400">
              {stats.rejected}
            </p>
          </div>
        </section>

        {/* reason summary */}
        <section className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
          {reasonSummary.map((item) => (
            <div key={item._id} className="app-card lift-hover p-6">
              <p className="text-sm text-zinc-400">{item._id}</p>
              <p className="mt-3 text-3xl font-bold text-white">
                {item.count}
              </p>
            </div>
          ))}
        </section>

        {/* MODULE 3 — AI layer (real-time LiveRiskAlerts removed; admin is alerted via SMS now) */}
        <AiSummaryCard />

        {/* MODULE 3 analytics — Product Risk Dashboard replaced with Email Integration */}
        <EmailComposeCard />
        <ReturnTrendAnalytics />
        <ReturnCostImpactCard />
        <DataExportCard />
        <CarbonFootprintCard />
        <SupplierPerformanceTable />
        <CustomerRiskProfiles />

        {/* review table */}
        <section className="app-card p-6">
          <div className="mb-5 flex flex-col gap-3 md:flex-row">
            <input
              placeholder="Search product / SKU / customer"
              value={filters.search}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  search: e.target.value,
                }))
              }
            />

            <select
              value={filters.status}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  status: e.target.value,
                }))
              }
            >
              <option>All</option>
              <option>Pending</option>
              <option>Approved</option>
              <option>Rejected</option>
              <option>Cancelled</option>
            </select>

            <select
              value={filters.risk}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  risk: e.target.value,
                }))
              }
            >
              <option>All</option>
              <option>Low</option>
              <option>Medium</option>
              <option>High</option>
            </select>

            <button
              onClick={loadData}
              className="rounded-2xl bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700"
            >
              Refresh
            </button>
          </div>

          <ReturnTable
            items={filteredItems}
            mode="admin"
            onView={setViewingItem}
            onApprove={approve}
            onReject={reject}
            onHistory={loadCustomerHistory}
          />
        </section>

        {/* customer history */}
        {!!selectedCustomerHistory.length && (
          <section className="app-card p-6">
            <h2 className="text-2xl font-bold text-white">
              {historyTitle}'s History
            </h2>

            <p className="mb-4 text-zinc-400">
              Historical return activity for behavioral review.
            </p>

            <div className="space-y-3">
              {selectedCustomerHistory.map((item) => (
                <div
                  key={item._id}
                  className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-semibold text-white">
                      {item.productName}
                    </span>

                    <span className="pill bg-zinc-800 text-zinc-300">
                      {item.reason}
                    </span>

                    <span className="pill bg-zinc-800 text-zinc-300">
                      {item.status}
                    </span>

                    <span className="pill bg-red-500/10 text-red-300 ring-1 ring-red-500/20">
                      Risk: {item.risk?.score} ({item.risk?.level})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* details modal */}
      <ReturnDetailsModal
        item={viewingItem}
        onClose={() => setViewingItem(null)}
        onReviewSaved={() => {
          setViewingItem(null);
          loadData();
        }}
      />
    </Layout>
  );
};

export default AdminDashboard;