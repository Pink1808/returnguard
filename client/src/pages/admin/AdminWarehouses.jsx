// FILE LOCATION: client/src/pages/admin/AdminWarehouses.jsx
// Warehouse Management System — Admin CRUD.
//
// Views:
//   1) List view  — table of warehouses with Edit / Delete buttons.
//   2) Form view  — create or edit. On successful submit, returns to list.
//
// Uses the new `/api/warehouses` CRUD endpoints (soft delete by default).

import { useEffect, useState } from "react";
import Layout from "../../components/common/Layout";
import api from "../../services/api";
import WarehouseForm from "../../components/admin/WarehouseForm";

const AdminWarehouses = () => {
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [mode, setMode] = useState("list"); // "list" | "create" | "edit"
  const [editTarget, setEditTarget] = useState(null);
  const [banner, setBanner] = useState("");

  const loadWarehouses = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/warehouses");
      setWarehouses(data);
    } catch (err) {
      setBanner(err.response?.data?.message || "Could not load warehouses.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWarehouses();
  }, []);

  // --- Submit handlers ---
  const handleCreate = async (payload) => {
    setSubmitting(true);
    setBanner("");
    try {
      await api.post("/warehouses", payload);
      await loadWarehouses();
      setMode("list");
      setBanner("Warehouse created successfully.");
    } catch (err) {
      setBanner(err.response?.data?.message || "Create failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdate = async (payload) => {
    if (!editTarget?._id) return;
    setSubmitting(true);
    setBanner("");
    try {
      await api.put(`/warehouses/${editTarget._id}`, payload);
      await loadWarehouses();
      setMode("list");
      setEditTarget(null);
      setBanner("Warehouse updated successfully.");
    } catch (err) {
      setBanner(err.response?.data?.message || "Update failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (warehouse) => {
    if (!warehouse?._id) return;
    if (!window.confirm(`Delete warehouse "${warehouse.name}"?`)) return;
    try {
      await api.delete(`/warehouses/${warehouse._id}`);
      await loadWarehouses();
      setBanner(`Deleted "${warehouse.name}".`);
    } catch (err) {
      setBanner(err.response?.data?.message || "Delete failed.");
    }
  };

  // --- Views ---
  return (
    <Layout>
      <div className="space-y-8">
        {/* hero */}
        <section className="app-card p-6 md:p-8">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-red-400">
            Warehouse Management
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-white md:text-4xl">
            {mode === "create"
              ? "Add a new warehouse"
              : mode === "edit"
              ? `Edit: ${editTarget?.name || ""}`
              : "Manage warehouses"}
          </h1>
          <p className="mt-3 max-w-3xl text-zinc-400">
            {mode === "list"
              ? "Create, edit, and remove warehouses. Updates here feed directly into return routing."
              : "Fill out the fields below and click the map to place the pickup location."}
          </p>
        </section>

        {banner && (
          <div className="app-card px-5 py-3 text-sm text-zinc-200">
            {banner}
          </div>
        )}

        {mode === "list" && (
          <section className="app-card p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-white">All Warehouses</h2>
                <p className="text-sm text-zinc-400">
                  {loading
                    ? "Loading..."
                    : `${warehouses.length} warehouse${
                        warehouses.length === 1 ? "" : "s"
                      } on record.`}
                </p>
              </div>
              <button
                onClick={() => {
                  setMode("create");
                  setEditTarget(null);
                }}
                className="rounded-2xl bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700"
              >
                + Add Warehouse
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="text-zinc-400">
                  <tr>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Location</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Lat / Lng</th>
                    <th className="px-3 py-2">Shipping Cost</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {warehouses.map((w) => (
                    <tr
                      key={w._id}
                      className="border-t border-zinc-800 text-zinc-200"
                    >
                      <td className="px-3 py-3 font-semibold text-white">
                        {w.name}
                      </td>
                      <td className="px-3 py-3">
                        {w.location || w.address || "—"}
                      </td>
                      <td className="px-3 py-3">
                        <span className="pill bg-zinc-800 text-zinc-300">
                          {w.category ||
                            w.specialization ||
                            w.field ||
                            "General"}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-zinc-400">
                        {Number(w.lat).toFixed(4)},{" "}
                        {Number(w.lng).toFixed(4)}
                      </td>
                      <td className="px-3 py-3">
                        ${Number(
                          typeof w.shippingCost === "number"
                            ? w.shippingCost
                            : w.handlingCost ?? 0
                        ).toFixed(2)}
                      </td>
                      <td className="px-3 py-3">
                        {w.active === false ? (
                          <span className="pill bg-zinc-800 text-zinc-400">
                            Inactive
                          </span>
                        ) : (
                          <span className="pill bg-emerald-500/10 text-emerald-300 ring-1 ring-emerald-500/20">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => {
                              setEditTarget(w);
                              setMode("edit");
                            }}
                            className="rounded-xl bg-zinc-800 px-3 py-2 text-sm text-white hover:bg-zinc-700"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(w)}
                            className="rounded-xl bg-red-600/90 px-3 py-2 text-sm text-white hover:bg-red-700"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!warehouses.length && !loading && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-3 py-8 text-center text-zinc-500"
                      >
                        No warehouses yet. Click “Add Warehouse” to create one.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {mode === "create" && (
          <section className="app-card p-6">
            <WarehouseForm
              submitting={submitting}
              onSubmit={handleCreate}
              onCancel={() => setMode("list")}
            />
          </section>
        )}

        {mode === "edit" && editTarget && (
          <section className="app-card p-6">
            <WarehouseForm
              initialValue={editTarget}
              submitting={submitting}
              onSubmit={handleUpdate}
              onCancel={() => {
                setMode("list");
                setEditTarget(null);
              }}
            />
          </section>
        )}
      </div>
    </Layout>
  );
};

export default AdminWarehouses;
