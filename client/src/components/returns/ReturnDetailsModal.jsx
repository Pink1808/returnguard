// Admin Review Status / Admin Evidence Review workflow was removed — the AI
// semantic check is now the only evidence gate. This modal is read-only for
// admins; they just Approve or Reject from the table.

const labelStyle =
  "inline-flex rounded-full bg-zinc-900 px-3 py-1 text-xs font-semibold text-zinc-300 ring-1 ring-zinc-800";

// `onReviewSaved` is kept as a prop name for backward compatibility with
// AdminDashboard, but it's no longer invoked from inside this component.
const ReturnDetailsModal = ({ item, onClose }) => {
  if (!item) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-[32px] border border-white/10 bg-zinc-950/95 p-6 shadow-[0_30px_90px_rgba(0,0,0,0.55)]">
        <div className="mb-6 flex flex-col gap-4 border-b border-zinc-800 pb-6 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="mb-2 text-sm font-semibold uppercase tracking-[0.2em] text-red-400">
              Return overview
            </p>
            <h2 className="text-3xl font-bold text-white">{item.productName}</h2>
            <p className="mt-2 text-zinc-400">Complete request, evidence, risk, and workflow information.</p>
          </div>

          <button
            onClick={onClose}
            className="rounded-2xl bg-zinc-800 px-4 py-2 font-semibold text-white ring-1 ring-zinc-700 hover:bg-red-600"
          >
            Close
          </button>
        </div>

        <div className="grid gap-6 xl:grid-cols-2">
          <div className="app-card p-5">
            <h3 className="mb-4 text-lg font-bold text-white">Request Details</h3>

            <div className="space-y-3 text-sm">
              <p>
                <span className={labelStyle}>SKU</span>
                <span className="ml-2 text-zinc-200">{item.productSku || "N/A"}</span>
              </p>

              <p>
                <span className={labelStyle}>Type</span>
                <span className="ml-2 text-zinc-200">{item.productType}</span>
              </p>

              <p>
                <span className={labelStyle}>Reason</span>
                <span className="ml-2 text-zinc-200">{item.reason}</span>
              </p>

              <p>
                <span className={labelStyle}>Status</span>
                <span className="ml-2 text-zinc-200">{item.status}</span>
              </p>

              <p>
                <span className={labelStyle}>Address</span>
                <span className="ml-2 text-zinc-200">{item.pickupLocation?.address || "N/A"}</span>
              </p>

              <div>
                <p className="mb-2">
                  <span className={labelStyle}>Description</span>
                </p>
                <div className="rounded-2xl bg-zinc-900 p-4 text-zinc-300 ring-1 ring-zinc-800">
                  {item.description || "No description"}
                </div>
              </div>
            </div>
          </div>

          <div className="app-card p-5">
            <h3 className="mb-4 text-lg font-bold text-white">System Review</h3>

            <div className="space-y-5 text-sm">
              <div>
                <p className="font-semibold text-white">Risk Score</p>
                <p className="mt-1 text-zinc-300">
                  {item.risk?.score || 0} ({item.risk?.level || "Low"})
                </p>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-zinc-400">
                  {(item.risk?.factors || []).map((factor, idx) => (
                    <li key={idx}>{factor}</li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="font-semibold text-white">Technical Image Quality</p>
                <p className="mt-1 text-zinc-300">Score: {item.imageQuality?.score || 0}</p>
                <p className="text-zinc-400">
                  Resolution: {item.imageQuality?.width || 0} × {item.imageQuality?.height || 0}
                </p>
                <p className="text-zinc-400">Notes: {item.imageQuality?.notes || "N/A"}</p>
              </div>

              <div>
                <p className="font-semibold text-white">
                  AI Semantic Check{" "}
                  <span
                    className={`ml-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${
                      item.imageSemantic?.source === "gemini"
                        ? "bg-sky-500/10 text-sky-300 ring-sky-500/20"
                        : item.imageSemantic?.source === "openai"
                        ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20"
                        : "bg-zinc-700/40 text-zinc-300 ring-zinc-600/40"
                    }`}
                  >
                    {item.imageSemantic?.source === "gemini"
                      ? "Gemini Vision"
                      : item.imageSemantic?.source === "openai"
                      ? "OpenAI Vision"
                      : "Skipped"}
                  </span>
                </p>
                <p className="mt-1 text-zinc-400">
                  Product Visible: {item.imageSemantic?.productVisible || "uncertain"}
                </p>
                <p className="text-zinc-400">
                  Defect Visible: {item.imageSemantic?.defectVisible || "uncertain"}
                </p>
                <p className="text-zinc-400">
                  Relevance: {item.imageSemantic?.relevance || "uncertain"}
                </p>
                <p className="text-zinc-400">
                  Class: {item.imageSemantic?.imageClass || "unreadable"}
                </p>
                {item.imageSemantic?.reasoning && (
                  <p className="mt-2 rounded-2xl bg-zinc-900 p-3 text-zinc-300 ring-1 ring-zinc-800">
                    {item.imageSemantic.reasoning}
                  </p>
                )}
              </div>

              <div>
                <p className="font-semibold text-white">System Evidence Decision</p>
                <p className="mt-1 text-zinc-400">
                  Technical: {item.evidenceReview?.technicalStatus || "N/A"}
                </p>
                <p className="text-zinc-400">
                  Decision: {item.evidenceReview?.evidenceDecision || "N/A"}
                </p>

                {item.evidenceReview?.autoFiltered && (
                  <div className="mt-3 rounded-2xl border border-red-500/20 bg-red-500/10 p-3 text-red-200">
                    {item.evidenceReview?.autoFilterReason || "Automatically filtered by system rules."}
                  </div>
                )}
              </div>

              {/* Admin Review Status card removed — AI vision is the single gate now. */}

              <div>
                <p className="font-semibold text-white">Routing</p>
                <p className="mt-1 text-zinc-400">
                  Warehouse: {item.assignedWarehouse?.name || "Not assigned"}
                </p>
                <p className="text-zinc-400">Distance: {item.routing?.distanceKm || 0} km</p>
                <p className="text-zinc-400">
                  Estimated Cost: {item.routing?.totalEstimatedCost || 0}
                </p>
              </div>

              <div>
                <p className="font-semibold text-white">Decision Note</p>
                <p className="mt-1 text-zinc-400">{item.decisionNote || "No decision yet"}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 app-card p-5">
          <h3 className="mb-4 text-lg font-bold text-white">Submitted Evidence Metadata</h3>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-2">
            <div className="rounded-2xl bg-zinc-900 p-4 ring-1 ring-zinc-800">
              <p className="text-xs uppercase tracking-[0.14em] text-zinc-500">Evidence Type</p>
              <p className="mt-2 font-semibold text-white">{item.evidenceMeta?.evidenceType || "N/A"}</p>
            </div>

            <div className="rounded-2xl bg-zinc-900 p-4 ring-1 ring-zinc-800">
              <p className="text-xs uppercase tracking-[0.14em] text-zinc-500">Customer Description</p>
              <p className="mt-2 font-semibold text-white">{item.description || "N/A"}</p>
            </div>
          </div>
        </div>

        {/* Admin Evidence Review form removed — admins now rely entirely on the AI Semantic
            Check and the System Evidence Decision sections above, and just Approve / Reject. */}

        {item.imageUrl && (
          <div className="mt-6 app-card p-5">
            <h3 className="mb-4 text-lg font-bold text-white">Evidence Image</h3>
            <div className="overflow-hidden rounded-[24px] border border-zinc-800">
              <img
                src={item.imageUrl}
                alt="Evidence"
                className="max-h-[520px] w-full object-cover transition duration-300 hover:scale-[1.02]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReturnDetailsModal; // export modal