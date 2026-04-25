// FILE LOCATION: client/src/components/customer/PhonePreferenceCard.jsx
// ---------------------------------------------------------------------------
// Small inline control for a customer to add or update their mobile number
// AFTER they've already registered. Drives the auto-generated SMS that fires
// when the admin approves or rejects one of their returns.
//
// Why this exists as a separate card:
//   Older accounts (pre-phone field) won't have a phone on file. Without a
//   UI to add one post-registration, they'd have to re-register to get SMS.
//   This card lets them patch it in from the dashboard.
// ---------------------------------------------------------------------------

import { useEffect, useState } from "react";
import api from "../../services/api";
import { useAuth } from "../../context/AuthContext";

const PhonePreferenceCard = () => {
  const { user, fetchMe } = useAuth();
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);

  // Seed from the logged-in user whenever the auth context refreshes.
  useEffect(() => {
    setPhone(user?.phone || "");
  }, [user?.phone]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch("/auth/me", { phone });
      // Re-hydrate the auth context so the rest of the app sees the new phone.
      await fetchMe();
      setSavedAt(Date.now());
    } catch (err) {
      alert(err.response?.data?.message || "Could not save phone number.");
    } finally {
      setSaving(false);
    }
  };

  const hasPhone = !!user?.phone;

  return (
    <section className="app-card p-6">
      <div className="flex flex-col gap-1 mb-4">
        <h2 className="text-xl font-bold text-white">SMS notifications</h2>
        <p className="text-sm text-zinc-400">
          Add your mobile number to receive an automatic text message when your
          return is approved or rejected. You don't need to type anything — the
          message is generated for you.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="flex flex-col gap-3 md:flex-row md:items-center"
      >
        <input
          type="tel"
          autoComplete="tel"
          placeholder="+8801712345678"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950/60 px-4 py-3 text-white placeholder-zinc-600 focus:border-red-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-red-600 px-5 py-3 font-semibold text-white transition hover:bg-red-500 disabled:opacity-60"
        >
          {saving ? "Saving..." : hasPhone ? "Update number" : "Save number"}
        </button>
      </form>

      <p className="mt-3 text-xs text-zinc-500">
        Include country code (e.g. <span className="font-mono">+8801712345678</span>).
        Leave blank to opt out.
        {savedAt ? (
          <span className="ml-2 text-emerald-400">Saved.</span>
        ) : null}
      </p>
    </section>
  );
};

export default PhonePreferenceCard;
