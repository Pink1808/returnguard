// FILE LOCATION: server/src/scripts/listGrokModels.js
// One-shot diagnostic: lists every model available on your xAI account.
// Usage (from the server/ folder):
//    node src/scripts/listGrokModels.js
// It will print a plain list. Pick whichever line starts with "grok-"
// and includes image/vision support, then paste that value into
// server/.env as XAI_VISION_MODEL=<that name> and restart nodemon.

require("dotenv").config();
const axios = require("axios");

(async () => {
  const apiKey = (process.env.XAI_API_KEY || "").trim();
  const baseUrl = (process.env.XAI_BASE_URL || "https://api.x.ai/v1").trim();
  if (!apiKey) {
    console.error("XAI_API_KEY is empty. Set it in server/.env first.");
    process.exit(1);
  }

  try {
    const { data } = await axios.get(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      timeout: 15000,
    });
    const models = data?.data || data?.models || [];
    if (!models.length) {
      console.log("xAI returned an empty model list. Raw body:", data);
      return;
    }
    console.log(`Your xAI account has ${models.length} model(s):\n`);
    for (const m of models) {
      const id = m.id || m.name || JSON.stringify(m);
      console.log(" •", id);
    }
    console.log(
      "\nPick a vision-capable one (usually contains 'vision' or is grok-4)"
    );
    console.log(
      "and paste it into server/.env as:\n  XAI_VISION_MODEL=<that id>"
    );
  } catch (err) {
    console.error(
      "Failed to list models — status:",
      err.response?.status,
      "body:",
      err.response?.data,
      "message:",
      err.message
    );
  }
})();
