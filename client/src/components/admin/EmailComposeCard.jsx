// FILE LOCATION: client/src/components/admin/EmailComposeCard.jsx
// Admin Email Integration — composer + recent log.
//
// Replaces the removed Product Risk Dashboard slot on the admin page.
// Admin picks a registered user (autocomplete) or types a free-form email,
// writes a subject + body, picks a category, and POSTs to /api/emails/send.
// The response is persisted server-side (EmailLog) and we render the latest
// 10 entries below the form so the team has a live feed of what went out.

import { useEffect, useMemo, useState } from "react";
import api from "../../services/api";

const CATEGORIES = [
  { value: "general", label: "General" },
  { value: "return_update", label: "Return Update" },
  { value: "warning", label: "Warning" },
  { value: "promotion", label: "Promotion" },
  { value: "other", label: "Other" },
];

const EmailComposeCard = () => {
  const [recipients, setRecipients] = useState([]);
  const [recipientMode, setRecipientMode] = useState("user"); // "user" | "custom"
  const [selectedUserId, setSelectedUserId] = useState("");
  const [customEmail, setCustomEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("general");
  const [logs, setLogs] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState("");

  const loadData = async () => {
    try {
      const [recRes, logRes] = await Promise.all([
        api.get("/emails/recipients"),
        api.get("/emails/logs", { params: { limit: 10 } }),
      ]);
      setRecipients(recRes.data || []);
      setLogs(logRes.data || []);
    } catch {
      // silent — card still usable with empty state
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectedUser = useMemo(
    () => recipients.find((r) => r._id === selectedUserId),
    [recipients, selectedUserId]
  );

  const resetForm = () => {
    setSubject("");
    setBody("");
    setCategory("general");
    setCustomEmail("");
    setSelectedUserId("");
  };

  const handleSend = async (e) => {
    e.preventDefault();
    setBanner("");

    if (!subject.trim()) return setBanner("Subject is required.");
    if (!body.trim()) return setBanner("Message body is required.");
    if (recipientMode === "user" && !selectedUserId)
      return setBanner("Pick a registered user.");
    if (recipientMode === "custom" && !customEmail.trim())
      return setBanner("Enter a recipient email.");

    setSubmitting(true);
    try {
      const payload = {
        subject: subject.trim(),
        body: body.trim(),
        category,
      };
      if (recipientMode === "user") payload.recipientUserId = selectedUserId;
      else payload.recipientEmail = customEmail.trim();

      const { data } = await api.post("/emails/send", payload);
      setBanner(data?.message || "Email sent.");
      resetForm();
      loadData();
    } catch (err) {
      setBanner(err.response?.data?.message || "Send failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="app-card p-6">
      <div className="mb-5">
        <h2 className="text-2xl font-bold text-white">Email Integration</h2>
        <p className="mt-2 text-zinc-400">
          Compose and send emails to customers or any address directly from the
          admin console. Every message is logged for audit.
        </p>
      </div>

      <form onSubmit={handleSend} className="space-y-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setRecipientMode("user")}
            className={`rounded-2xl px-4 py-2 text-sm font-semibold ${
              recipientMode === "user"
                ? "bg-red-600 text-white"
                : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
            }`}
          >
            Registered user
          </button>
          <button
            type="button"
            onClick={() => setRecipientMode("custom")}
            className={`rounded-2xl px-4 py-2 text-sm font-semibold ${
              recipientMode === "custom"
                ? "bg-red-600 text-white"
                : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
            }`}
          >
            Custom email
          </button>
        </div>

        {recipientMode === "user" ? (
          <div>
            <label className="mb-1 block text-sm text-zinc-400">
              Pick a user
            </label>
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-white"
            >
              <option value="">-- select --</option>
              {recipients.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.name} ({r.email}) · {r.role}
                </option>
              ))}
            </select>
            {selectedUser && (
              <p className="mt-2 text-xs text-zinc-500">
                Sending to {selectedUser.email}
              </p>
            )}
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-sm text-zinc-400">
              Recipient email
            </label>
            <input
              type="email"
              value={customEmail}
              onChange={(e) => setCustomEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-white"
            />
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-[1fr_220px]">
          <div>
            <label className="mb-1 block text-sm text-zinc-400">Subject</label>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Update on your recent return"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm text-zinc-400">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm text-zinc-400">Message</label>
          <textarea
            rows={6}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write the email body here…"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-white"
          />
        </div>

        {banner && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-2 text-sm text-zinc-200">
            {banner}
          </div>
        )}

        <div>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-2xl bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700 disabled:opacity-60"
          >
            {submitting ? "Sending..." : "Send Email"}
          </button>
        </div>
      </form>

      {/* Log preview */}
      <div className="mt-8">
        <h3 className="mb-3 text-lg font-bold text-white">Recent emails</h3>
        <div className="rounded-[24px] border border-zinc-800 bg-zinc-950/70">
          {logs.length === 0 ? (
            <p className="p-5 text-sm text-zinc-500">
              No emails sent yet. Compose one above to get started.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-800">
              {logs.map((log) => (
                <li key={log._id} className="p-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">
                      {log.subject}
                    </span>
                    <span className="pill bg-zinc-800 text-zinc-300">
                      {log.category}
                    </span>
                    <span
                      className={`pill ${
                        log.status === "sent"
                          ? "bg-emerald-500/10 text-emerald-300 ring-1 ring-emerald-500/20"
                          : log.status === "console"
                          ? "bg-amber-500/10 text-amber-300 ring-1 ring-amber-500/20"
                          : "bg-red-500/10 text-red-300 ring-1 ring-red-500/20"
                      }`}
                    >
                      {log.status}
                    </span>
                  </div>
                  <p className="mt-1 text-zinc-400">
                    To {log.recipientEmail}
                    {log.recipientName ? ` (${log.recipientName})` : ""} · by{" "}
                    {log.sentBy?.name || "Admin"} ·{" "}
                    {new Date(log.createdAt).toLocaleString()}
                  </p>
                  {log.errorMessage && (
                    <p className="mt-1 text-red-300">
                      Error: {log.errorMessage}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};

export default EmailComposeCard;
