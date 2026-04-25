import { useEffect, useState } from "react"; // import hooks
import api from "../../services/api"; // import api helper

const initialState = {
  productName: "", // product name
  productSku: "", // sku
  productType: "other", // product type
  supplierName: "", // supplier / vendor name
  estimatedWeightKg: 1, // estimated weight default
  reason: "Damaged", // reason
  description: "", // description
  pickupAddress: "", // pickup address
  pickupLat: "", // pickup latitude
  pickupLng: "", // pickup longitude
  evidenceType: "full_product", // evidence type only
  evidenceImage: null, // uploaded image
};

const ReturnForm = ({ editingItem, onSuccess, onCancelEdit }) => {
  const [form, setForm] = useState(initialState); // form state
  const [submitting, setSubmitting] = useState(false); // loading state

  // AI image pre-check state — drives the warning banner and disables submit
  // when the uploaded photo is not actually the product the customer claims.
  const [imageCheck, setImageCheck] = useState({
    status: "idle", // idle | checking | ok | warn | block | error
    message: "", // user-friendly sentence
  });

  useEffect(() => {
    if (editingItem) {
      setForm({
        productName: editingItem.productName || "",
        productSku: editingItem.productSku || "",
        productType: editingItem.productType || "other",
        supplierName: editingItem.supplierName || "",
        estimatedWeightKg: editingItem.estimatedWeightKg || 1,
        reason: editingItem.reason || "Damaged",
        description: editingItem.description || "",
        pickupAddress: editingItem.pickupLocation?.address || "",
        pickupLat: editingItem.pickupLocation?.lat || "",
        pickupLng: editingItem.pickupLocation?.lng || "",
        evidenceType: editingItem.evidenceMeta?.evidenceType || "full_product",
        evidenceImage: null,
      });
    } else {
      setForm(initialState);
    }
    setImageCheck({ status: "idle", message: "" });
  }, [editingItem]);

  // Call the server's AI-vision preview. Runs when image + productName + reason
  // are all present. Blocks submission if the AI says the image is irrelevant.
  const runImageCheck = async (file, productName, reason) => {
    if (!file || !productName || !reason) return;
    setImageCheck({ status: "checking", message: "Checking your image with AI…" });
    try {
      const fd = new FormData();
      fd.append("evidenceImage", file);
      fd.append("productName", productName);
      fd.append("reason", reason);
      const { data } = await api.post("/returns/preview-evidence", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setImageCheck({ status: data.status || (data.ok ? "ok" : "block"), message: data.message });
    } catch (error) {
      setImageCheck({
        status: "error",
        message: error.response?.data?.message || "Image check failed — you can still submit.",
      });
    }
  };

  const handleChange = (e) => {
    const { name, value, files } = e.target; // get input data
    const newValue = files ? files[0] : value;

    setForm((prev) => {
      const next = { ...prev, [name]: newValue };
      // Trigger the AI check whenever the image OR the product / reason changes
      if (name === "evidenceImage" && files?.[0]) {
        runImageCheck(files[0], next.productName, next.reason);
      } else if (
        (name === "productName" || name === "reason") &&
        next.evidenceImage &&
        next.productName
      ) {
        runImageCheck(next.evidenceImage, next.productName, next.reason);
      }
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault(); // stop refresh

    // Hard-block submission if the AI determined the image is not the product.
    if (imageCheck.status === "block") {
      alert(
        `Please upload a correct image before submitting.\n\n${imageCheck.message}`
      );
      return;
    }

    setSubmitting(true); // start loading

    try {
      const payload = new FormData(); // build form data

      Object.keys(form).forEach((key) => {
        if (form[key] !== null && form[key] !== "") {
          payload.append(key, form[key]); // add field to payload
        }
      });

      if (editingItem) {
        await api.put(`/returns/${editingItem._id}`, payload, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        alert("Return updated successfully.");
      } else {
        await api.post("/returns", payload, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        alert("Return created successfully.");
      }

      setForm(initialState); // reset form
      setImageCheck({ status: "idle", message: "" });
      onSuccess(); // notify parent
    } catch (error) {
      alert(error.response?.data?.message || "Request failed.");
    } finally {
      setSubmitting(false); // stop loading
    }
  };

  // pick colors for the AI banner
  const bannerStyles = {
    checking: "border-zinc-700 bg-zinc-900 text-zinc-200",
    ok: "border-emerald-600/40 bg-emerald-500/10 text-emerald-200",
    warn: "border-amber-600/40 bg-amber-500/10 text-amber-200",
    block: "border-red-600/50 bg-red-500/10 text-red-200",
    error: "border-zinc-700 bg-zinc-900 text-zinc-300",
  };

  const bannerLabel = {
    checking: "Analyzing image…",
    ok: "Image verified",
    warn: "Image notice",
    block: "Image not accepted",
    error: "Check unavailable",
  };

  return (
    <section className="app-card p-6 md:p-8">
      <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="mb-2 text-sm font-semibold uppercase tracking-[0.2em] text-red-400">
            Return request form
          </p>
          <h2 className="text-2xl font-bold text-white">
            {editingItem ? "Edit Return Request" : "Create Return Request"}
          </h2>
          <p className="mt-2 text-zinc-400">
            Upload the product evidence and describe the issue clearly. The review team will evaluate relevance and support.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        <div>
          <h3 className="mb-4 text-lg font-semibold text-white">Product Details</h3>

          <div className="grid gap-4 md:grid-cols-2">
            <input
              name="productName"
              placeholder="Product Name"
              value={form.productName}
              onChange={handleChange}
              required
            />

            <input
              name="productSku"
              placeholder="Product SKU (example: HP-001)"
              value={form.productSku}
              onChange={handleChange}
            />

            <select name="productType" value={form.productType} onChange={handleChange}>
              <option value="electronics">Electronics</option>
              <option value="fashion">Fashion</option>
              <option value="beauty">Beauty</option>
              <option value="home">Home</option>
              <option value="other">Other</option>
            </select>
            <input
              name="supplierName"
              placeholder="Supplier / Vendor Name"
              value={form.supplierName}
              onChange={handleChange}
            />

            <input
              name="estimatedWeightKg"
              type="number"
              min="0.1"
              step="0.1"
              placeholder="Estimated Weight (kg)"
              value={form.estimatedWeightKg}
              onChange={handleChange}
            />

            <select name="reason" value={form.reason} onChange={handleChange}>
              <option value="Damaged">Damaged</option>
              <option value="Size Issue">Size Issue</option>
              <option value="Wrong Product">Wrong Product</option>
              <option value="Defective">Defective</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>

        <div>
          <h3 className="mb-4 text-lg font-semibold text-white">Evidence Submission</h3>

          <div className="grid gap-4 md:grid-cols-2">
            <select name="evidenceType" value={form.evidenceType} onChange={handleChange}>
              <option value="full_product">Full Product</option>
              <option value="defect_closeup">Defect Close-up</option>
              <option value="wrong_item">Wrong Item</option>
              <option value="package_label">Package / Label</option>
              <option value="other">Other</option>
            </select>

            <div className="md:col-span-2">
              <textarea
                name="description"
                rows="4"
                placeholder="Describe what is wrong and what the reviewer should look for in the uploaded image."
                value={form.description}
                onChange={handleChange}
              />
            </div>

            <div className="md:col-span-2">
              <input type="file" name="evidenceImage" accept="image/*" onChange={handleChange} />
              <p className="mt-2 text-xs text-zinc-500">
                AI automatically verifies that your photo actually shows the product you selected.
              </p>

              {imageCheck.status !== "idle" && (
                <div
                  className={`mt-3 rounded-xl border px-4 py-3 text-sm ${
                    bannerStyles[imageCheck.status] || bannerStyles.error
                  }`}
                >
                  <p className="font-semibold">
                    {bannerLabel[imageCheck.status] || "Notice"}
                  </p>
                  <p className="mt-1">{imageCheck.message}</p>
                </div>
              )}
            </div>
          </div>
        </div>

        <div>
          <h3 className="mb-4 text-lg font-semibold text-white">Pickup Details</h3>

          <div className="grid gap-4 md:grid-cols-3">
            <input
              name="pickupAddress"
              placeholder="Pickup Address"
              value={form.pickupAddress}
              onChange={handleChange}
              required
            />

            <input
              name="pickupLat"
              placeholder="Pickup Latitude"
              value={form.pickupLat}
              onChange={handleChange}
              required
            />

            <input
              name="pickupLng"
              placeholder="Pickup Longitude"
              value={form.pickupLng}
              onChange={handleChange}
              required
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={submitting || imageCheck.status === "block" || imageCheck.status === "checking"}
            className="rounded-2xl bg-red-600 px-6 py-3 font-semibold text-white shadow-lg shadow-red-950/25 hover:bg-red-700 disabled:opacity-60"
          >
            {submitting
              ? "Saving..."
              : imageCheck.status === "checking"
              ? "Verifying image..."
              : imageCheck.status === "block"
              ? "Replace the image first"
              : editingItem
              ? "Update Return"
              : "Submit Return"}
          </button>

          {editingItem && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="rounded-2xl bg-zinc-800 px-6 py-3 font-semibold text-white ring-1 ring-zinc-700 hover:bg-zinc-700"
            >
              Cancel Edit
            </button>
          )}
        </div>
      </form>
    </section>
  );
};

export default ReturnForm; // export form
