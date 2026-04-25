// FILE LOCATION: server/src/scripts/listGeminiModels.js
// Lists every Gemini model your API key can reach, on both v1beta and v1,
// and flags the ones that support generateContent (what we need for vision).
// Usage (from the server/ folder):
//    node src/scripts/listGeminiModels.js

require("dotenv").config();
const axios = require("axios");

(async () => {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey || apiKey.includes("your_key_here")) {
    console.error("GEMINI_API_KEY is empty or a placeholder. Fix server/.env first.");
    process.exit(1);
  }

  for (const version of ["v1beta", "v1"]) {
    console.log(`\n=== ${version} ===`);
    try {
      const { data } = await axios.get(
        `https://generativelanguage.googleapis.com/${version}/models?key=${encodeURIComponent(
          apiKey
        )}`,
        { timeout: 15000 }
      );
      const models = data?.models || [];
      if (!models.length) {
        console.log("(no models returned)");
        continue;
      }
      for (const m of models) {
        const id = (m.name || "").replace(/^models\//, "");
        const methods = m.supportedGenerationMethods || [];
        const canGenerate = methods.includes("generateContent");
        const tag = canGenerate ? "✅ generateContent" : "   (no generateContent)";
        console.log(` • ${id}  ${tag}`);
      }
    } catch (err) {
      console.error(
        `  ${version} ListModels failed — status:`,
        err.response?.status,
        "body:",
        JSON.stringify(err.response?.data || {}),
        "msg:",
        err.message
      );
    }
  }

  console.log(
    "\nPick ANY model above marked ✅. Paste it into server/.env as:\n  GEMINI_MODEL=<that id>\nthen restart nodemon."
  );
})();
