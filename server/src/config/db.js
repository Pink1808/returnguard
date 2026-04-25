// FILE LOCATION: server/src/config/db.js
// Connects to MongoDB Atlas.
//
// IMPORTANT: Some ISPs / campus Wi-Fi / routers block or mis-handle DNS SRV
// records, which breaks the `mongodb+srv://` scheme. To avoid that, we force
// Node.js to resolve DNS through Google (8.8.8.8) and Cloudflare (1.1.1.1)
// before we hand the URI to mongoose. This is the programmatic equivalent of
// changing your Windows DNS settings — but it only affects this Node process,
// not your whole computer.
//
// We also auto-retry a few times with backoff in case the first lookup races
// with Node's built-in DNS cache warming up.

const mongoose = require("mongoose");
const dns = require("dns");

// --- Force reliable DNS servers for this Node process ---
// (Has no effect on your OS — just this server.js run.)
try {
  dns.setServers(["8.8.8.8", "1.1.1.1", "8.8.4.4", "1.0.0.1"]);
  console.log("[db] DNS servers forced to Google + Cloudflare (8.8.8.8, 1.1.1.1)");
} catch (e) {
  console.warn("[db] Could not override DNS servers:", e.message);
}

// Optional: prefer IPv4 first. Some ISPs return broken IPv6 routes for Atlas.
try {
  dns.setDefaultResultOrder && dns.setDefaultResultOrder("ipv4first");
} catch (_) {}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const connectDB = async () => {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error("[db] MONGO_URI is not set in server/.env");
    process.exit(1);
  }

  const maxAttempts = 4;
  let lastErr = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const conn = await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 20000, // give Atlas 20s to respond
        socketTimeoutMS: 45000,
        family: 4, // force IPv4 — avoids broken IPv6 routes on some networks
      });
      console.log(`MongoDB connected: ${conn.connection.host}`);
      return;
    } catch (error) {
      lastErr = error;
      const msg = error.message || String(error);
      const isDns =
        msg.includes("querySrv") ||
        msg.includes("ECONNREFUSED") ||
        msg.includes("ENOTFOUND") ||
        msg.includes("ETIMEOUT") ||
        msg.includes("ESERVFAIL");

      console.error(
        `[db] Attempt ${attempt}/${maxAttempts} failed:`,
        msg
      );

      if (!isDns) break; // non-DNS errors (bad password, etc.) — don't retry

      if (attempt < maxAttempts) {
        const delay = 1500 * attempt;
        console.log(`[db] Retrying in ${delay}ms…`);
        await sleep(delay);
      }
    }
  }

  // All retries exhausted — print a helpful guide and exit.
  console.error(
    "\n=============================================================="
  );
  console.error("DB connection failed after all retries.");
  console.error("Most likely cause: your network is blocking MongoDB Atlas DNS");
  console.error("(SRV records) or the Atlas IP allowlist is missing your IP.");
  console.error("");
  console.error("Quick fixes to try, in order:");
  console.error(" 1) MongoDB Atlas → Network Access → Add IP 0.0.0.0/0");
  console.error("    (allows any IP — fine for a school project).");
  console.error(" 2) Turn off any VPN, then `npm run dev` again.");
  console.error(" 3) Switch to a phone hotspot and try again — proves whether");
  console.error("    it's your current Wi-Fi blocking SRV DNS lookups.");
  console.error(" 4) Replace MONGO_URI in server/.env with the non-SRV form");
  console.error("    (Atlas → Connect → Drivers → Node.js 2.2.12 or later).");
  console.error("==============================================================\n");
  console.error("Last error:", lastErr && lastErr.message);
  process.exit(1);
};

module.exports = connectDB;
