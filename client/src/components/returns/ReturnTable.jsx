const badgeColor = (status) => { // choose status color style
  if (status === "Approved") return "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/20"; // approved style
  if (status === "Rejected") return "bg-red-500/15 text-red-300 ring-1 ring-red-500/20"; // rejected style
  if (status === "Cancelled") return "bg-zinc-700/40 text-zinc-300 ring-1 ring-zinc-600"; // cancelled style
  return "bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/20"; // pending style
};

const riskColor = (risk) => { // choose risk badge color
  if (risk === "High") return "bg-red-500/15 text-red-300 ring-1 ring-red-500/20"; // high risk style
  if (risk === "Medium") return "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/20"; // medium risk style
  return "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/20"; // low risk style
};

const ReturnTable = ({
  items = [], // list of returns to show
  mode = "customer", // current role mode
  onView, // view handler
  onEdit, // edit handler
  onCancel, // cancel handler
  onApprove, // approve handler
  onReject, // reject handler
  onHistory, // history handler
}) => {
  return (
    <div className="overflow-hidden rounded-[28px] border border-zinc-800 bg-zinc-950/70">
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead className="border-b border-zinc-800 bg-zinc-900/80">
            <tr className="text-left text-xs uppercase tracking-[0.15em] text-zinc-500">
              <th className="px-5 py-4 font-semibold">Product</th>
              <th className="px-5 py-4 font-semibold">Reason</th>
              <th className="px-5 py-4 font-semibold">Risk</th>
              <th className="px-5 py-4 font-semibold">Image Quality</th>
              <th className="px-5 py-4 font-semibold">Status</th>
              {mode !== "customer" && <th className="px-5 py-4 font-semibold">Customer</th>}
              <th className="px-5 py-4 font-semibold">Warehouse</th>
              <th className="px-5 py-4 font-semibold">Actions</th>
            </tr>
          </thead>

          <tbody>
            {items.map((item) => {
              // Admin can act on any return that hasn't reached a terminal state.
              // "Under Review" status was removed — Pending is the only active state now.
              const adminCanReview =
                mode === "admin" && item.status === "Pending";

              return (
                <tr
                  key={item._id}
                  className="border-b border-zinc-900 text-sm transition duration-200 hover:bg-white/[0.03]"
                >
                  <td className="px-5 py-5 align-top">
                    <div className="font-semibold text-white">{item.productName}</div>
                    <div className="mt-1 text-xs text-zinc-500">{item.productSku || "No SKU"}</div>
                    <div className="mt-2 inline-flex rounded-full bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-400 ring-1 ring-zinc-800">
                      {item.productType || "other"}
                    </div>
                  </td>

                  <td className="px-5 py-5 align-top">
                    <span className="inline-flex rounded-full bg-zinc-900 px-3 py-1 text-xs font-semibold text-zinc-300 ring-1 ring-zinc-800">
                      {item.reason}
                    </span>
                  </td>

                  <td className="px-5 py-5 align-top">
                    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${riskColor(item.risk?.level)}`}>
                      {item.risk?.level || "Low"}
                    </span>
                    <div className="mt-2 text-xs text-zinc-500">Score: {item.risk?.score || 0}</div>
                  </td>

                  <td className="px-5 py-5 align-top">
                    <div className="font-semibold text-white">{item.imageQuality?.score || 0}</div>
                    <div className="mt-1 text-xs text-zinc-500">
                      {item.imageQuality?.width || 0} × {item.imageQuality?.height || 0}
                    </div>
                    {item.evidenceReview?.autoFiltered && (
                      <div className="mt-2 inline-flex rounded-full bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-300 ring-1 ring-red-500/20">
                        Auto filtered
                      </div>
                    )}
                  </td>

                  <td className="px-5 py-5 align-top">
                    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${badgeColor(item.status)}`}>
                      {item.status}
                    </span>
                  </td>

                  {mode !== "customer" && (
                    <td className="px-5 py-5 align-top">
                      <div className="font-medium text-white">{item.customer?.name}</div>
                      <div className="mt-1 text-xs text-zinc-500">{item.customer?.email}</div>
                    </td>
                  )}

                  <td className="px-5 py-5 align-top">
                    <div className="text-white">{item.assignedWarehouse?.name || "Not assigned"}</div>
                    <div className="mt-1 text-xs text-zinc-500">
                      {item.routing?.distanceKm ? `${item.routing.distanceKm} km` : ""}
                    </div>
                  </td>

                  <td className="px-5 py-5 align-top">
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => onView?.(item)}
                        className="rounded-xl bg-zinc-800 px-3 py-2 text-xs font-semibold text-white ring-1 ring-zinc-700 hover:bg-zinc-700"
                      >
                        View
                      </button>

                      {mode === "customer" &&
                        !["Approved", "Rejected", "Cancelled"].includes(item.status) && (
                          <>
                            <button
                              onClick={() => onEdit?.(item)}
                              className="rounded-xl bg-amber-500 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-600"
                            >
                              Edit
                            </button>

                            <button
                              onClick={() => onCancel?.(item._id)}
                              className="rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              Cancel
                            </button>
                          </>
                        )}

                      {mode === "admin" && (
                        <>
                          {adminCanReview && (
                            <>
                              <button
                                onClick={() => onApprove?.(item._id)}
                                className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                Approve
                              </button>

                              <button
                                onClick={() => onReject?.(item._id)}
                                className="rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
                              >
                                Reject
                              </button>
                            </>
                          )}

                          <button
                            onClick={() => onHistory?.(item.customer?._id)}
                            className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                          >
                            History
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}

            {!items.length && (
              <tr>
                <td
                  colSpan={mode === "customer" ? 7 : 8}
                  className="px-6 py-16 text-center"
                >
                  <div className="mx-auto max-w-md">
                    <div className="mb-4 text-lg font-semibold text-white">No data found</div>
                    <p className="text-sm text-zinc-500">
                      When return requests are available, they will appear here with status, risk, evidence, and workflow actions.
                    </p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ReturnTable; // export table