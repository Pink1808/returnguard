import { useEffect, useMemo, useState } from "react"; // import hooks
import Layout from "../../components/common/Layout"; // shared layout
import ReturnForm from "../../components/returns/ReturnForm"; // return form
import ReturnTable from "../../components/returns/ReturnTable"; // return table
import ReturnDetailsModal from "../../components/returns/ReturnDetailsModal"; // details modal
import PhonePreferenceCard from "../../components/customer/PhonePreferenceCard"; // add/update mobile for SMS
import api from "../../services/api"; // api helper

const CustomerDashboard = () => {
  const [items, setItems] = useState([]); // store return list
  const [editingItem, setEditingItem] = useState(null); // store item being edited
  const [viewingItem, setViewingItem] = useState(null); // store item being viewed

  const loadReturns = async () => {
    try {
      const { data } = await api.get("/returns/me"); // load current user's returns
      setItems(data); // save returns
    } catch {
      alert("Could not load your return history."); // show error
    }
  };

  const cancelReturn = async (id) => {
    try {
      await api.patch(`/returns/${id}/cancel`); // cancel selected return
      loadReturns(); // refresh list
    } catch (error) {
      alert(error.response?.data?.message || "Cancel failed."); // show error
    }
  };

  useEffect(() => {
    loadReturns(); // load data on page open
  }, []);

  const stats = useMemo(() => {
    return {
      total: items.length, // total return count
      pending: items.filter((i) => i.status === "Pending").length, // pending count ("Under Review" removed)
      approved: items.filter((i) => i.status === "Approved").length, // approved count
      rejected: items.filter((i) => i.status === "Rejected").length, // rejected count
    };
  }, [items]);

  return (
    <Layout>
      <div className="space-y-8">
        {/* hero section */}
        <section className="app-card lift-hover overflow-hidden p-6 md:p-8">
          <div className="absolute" />
          <div className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
            <div>
              <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-red-400">
                Customer workspace
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-white md:text-4xl">
                Manage your returns with clarity and control.
              </h1>
              <p className="mt-3 max-w-2xl text-zinc-400">
                Submit new return requests, track status changes, and review detailed evidence-based decisions.
              </p>
            </div>

            <div className="glass-panel p-5">
              <p className="text-sm text-zinc-400">Current system focus</p>
              <p className="mt-2 text-lg font-semibold text-white">
                Transparent return tracking and review visibility
              </p>
            </div>
          </div>
        </section>

        {/* stats */}
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="app-card lift-hover p-6">
            <p className="text-sm text-zinc-400">Total Returns</p>
            <p className="mt-3 text-4xl font-bold text-white">{stats.total}</p>
          </div>

          <div className="app-card lift-hover p-6">
            <p className="text-sm text-zinc-400">Pending</p>
            <p className="mt-3 text-4xl font-bold text-amber-400">{stats.pending}</p>
          </div>

          <div className="app-card lift-hover p-6">
            <p className="text-sm text-zinc-400">Approved</p>
            <p className="mt-3 text-4xl font-bold text-emerald-400">{stats.approved}</p>
          </div>

          <div className="app-card lift-hover p-6">
            <p className="text-sm text-zinc-400">Rejected</p>
            <p className="mt-3 text-4xl font-bold text-red-400">{stats.rejected}</p>
          </div>
        </section>

        {/* SMS preferences — existing accounts without a phone can add one here */}
        <PhonePreferenceCard />

        {/* return form */}
        <ReturnForm
          editingItem={editingItem}
          onSuccess={() => {
            setEditingItem(null); // exit edit mode
            loadReturns(); // refresh list
          }}
          onCancelEdit={() => setEditingItem(null)} // cancel edit mode
        />

        {/* history section */}
        <section className="app-card p-6">
          <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="text-2xl font-bold text-white">My Return History</h2>
              <p className="text-zinc-400">
                Every submitted return remains visible here for tracking and review.
              </p>
            </div>
          </div>

          <ReturnTable
            items={items}
            mode="customer"
            onView={setViewingItem}
            onEdit={setEditingItem}
            onCancel={cancelReturn}
          />
        </section>
      </div>

      <ReturnDetailsModal item={viewingItem} onClose={() => setViewingItem(null)} />
    </Layout>
  );
};

export default CustomerDashboard; // export page