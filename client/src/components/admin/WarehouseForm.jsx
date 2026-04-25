// FILE LOCATION: client/src/components/admin/WarehouseForm.jsx
// Shared form for BOTH create and edit flows.
//
// Fields: Name, Location, Category, Latitude, Longitude, Shipping Cost.
// Latitude / Longitude are kept in sync with a clickable OpenStreetMap.
// On submit, the parent decides whether to POST (create) or PUT (update).

import { useEffect, useState } from "react";
import WarehouseMapPicker from "./WarehouseMapPicker";

const DEFAULT_STATE = {
  name: "",
  location: "",
  category: "General",
  lat: 23.7639, // Dhaka default
  lng: 90.3985,
  shippingCost: 50,
};

const WarehouseForm = ({ initialValue, onSubmit, onCancel, submitting }) => {
  const [form, setForm] = useState(DEFAULT_STATE);
  const [error, setError] = useState("");

  // Hydrate form when editing an existing warehouse
  useEffect(() => {
    if (initialValue) {
      setForm({
        name: initialValue.name || "",
        location: initialValue.location || initialValue.address || "",
        category:
          initialValue.category ||
          initialValue.specialization ||
          initialValue.field ||
          "General",
        lat: typeof initialValue.lat === "number" ? initialValue.lat : 23.7639,
        lng: typeof initialValue.lng === "number" ? initialValue.lng : 90.3985,
        shippingCost:
          typeof initialValue.shippingCost === "number"
            ? initialValue.shippingCost
            : typeof initialValue.handlingCost === "number"
            ? initialValue.handlingCost
            : 50,
      });
    } else {
      setForm(DEFAULT_STATE);
    }
  }, [initialValue]);

  const updateField = (key, value) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!form.name.trim()) return setError("Name is required.");
    if (!form.location.trim()) return setError("Location is required.");
    if (Number.isNaN(Number(form.lat)) || Number.isNaN(Number(form.lng))) {
      return setError("Latitude and Longitude must be valid numbers.");
    }
    if (Number(form.shippingCost) < 0) {
      return setError("Shipping cost cannot be negative.");
    }

    await onSubmit({
      name: form.name.trim(),
      location: form.location.trim(),
      category: form.category.trim() || "General",
      lat: Number(form.lat),
      lng: Number(form.lng),
      shippingCost: Number(form.shippingCost),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm text-zinc-400">Name</label>
          <input
            value={form.name}
            onChange={(e) => updateField("name", e.target.value)}
            placeholder="e.g. Dhaka Central Warehouse"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm text-zinc-400">Location</label>
          <input
            value={form.location}
            onChange={(e) => updateField("location", e.target.value)}
            placeholder="e.g. Tejgaon, Dhaka"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm text-zinc-400">
            Category (Field / Specialization)
          </label>
          <select
            value={form.category}
            onChange={(e) => updateField("category", e.target.value)}
            className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-white"
          >
            <option value="General">General</option>
            <option value="Electronics">Electronics</option>
            <option value="Fashion">Fashion</option>
            <option value="Beauty">Beauty</option>
            <option value="Cold Storage">Cold Storage</option>
            <option value="Home">Home</option>
            <option value="Other">Other</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm text-zinc-400">
            Shipping Cost (per return)
          </label>
          <input
            type="number"
            min="0"
            step="1"
            value={form.shippingCost}
            onChange={(e) => updateField("shippingCost", e.target.value)}
            className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm text-zinc-400">Latitude</label>
          <input
            type="number"
            step="0.0001"
            value={form.lat}
            onChange={(e) => updateField("lat", e.target.value)}
            className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm text-zinc-400">Longitude</label>
          <input
            type="number"
            step="0.0001"
            value={form.lng}
            onChange={(e) => updateField("lng", e.target.value)}
            className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-white"
          />
        </div>
      </div>

      <WarehouseMapPicker
        lat={Number(form.lat)}
        lng={Number(form.lng)}
        onChange={(la, ln) => {
          updateField("lat", Number(la.toFixed(6)));
          updateField("lng", Number(ln.toFixed(6)));
        }}
      />

      {error && (
        <p className="rounded-xl border border-red-700/40 bg-red-950/40 px-4 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-2xl bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700 disabled:opacity-60"
        >
          {submitting
            ? "Saving..."
            : initialValue?._id
            ? "Update Warehouse"
            : "Create Warehouse"}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-2xl bg-zinc-800 px-5 py-3 font-semibold text-zinc-200 hover:bg-zinc-700"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
};

export default WarehouseForm;
