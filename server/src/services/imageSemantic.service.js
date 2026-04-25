// FILE LOCATION: server/src/services/imageSemantic.service.js
// TEACHER'S MODIFICATION — Semantic image analysis.
//
// WHY THIS FILE EXISTS:
//   The original imageQuality.service.js only checks *technical* things
//   (mime type, size, resolution). The teacher said that is NOT enough —
//   irrelevant scenery and perfectly fine products must be filtered too.
//
// WHAT THIS DOES:
//   Sends the uploaded image to a vision model and asks it to emit STRICT
//   JSON describing:
//     - productVisible      "yes" | "no" | "uncertain"
//     - defectVisible       "yes" | "no" | "uncertain"
//     - relevance           "relevant" | "irrelevant" | "uncertain"
//     - imageClass          "product_with_defect" | "product_no_defect"
//                           | "irrelevant_scene" | "unreadable"
//     - reasoning           short explanation from the model
//
// PROVIDER PRIORITY:
//   1) Gemini (Google) — primary. FREE tier, uses REST API generateContent
//      on generativelanguage.googleapis.com with inline base64 image.
//   2) Grok (xAI) — fallback. Uses the OpenAI-compatible /v1/chat/completions
//      endpoint. Disabled if the xAI team has no credits.
//   3) OpenAI Responses API — paid fallback.
//   4) Safe "uncertain" fallback so the request still flows to admin review.

const fs = require("fs");
const path = require("path");
const axios = require("axios"); // for the Grok REST call
let OpenAI = null; // lazy-loaded so missing module never crashes boot
try {
  OpenAI = require("openai");
} catch {
  OpenAI = null;
}

// ---- Shared helpers ----

// Safe default: tell the caller we didn't analyze but don't crash anything.
const uncertainResult = (note) => ({
  analyzed: false,
  productVisible: "uncertain",
  defectVisible: "uncertain",
  relevance: "uncertain",
  imageClass: "unreadable",
  reasoning: note || "Semantic analysis not available.",
  source: "fallback",
});

// Clamp raw model output into a known-good shape so downstream code is safe.
const normalize = (raw) => {
  const allowedYNU = new Set(["yes", "no", "uncertain"]);
  const allowedRel = new Set(["relevant", "irrelevant", "uncertain"]);
  const allowedCls = new Set([
    "product_with_defect",
    "product_no_defect",
    "irrelevant_scene",
    "unreadable",
  ]);

  const productVisible = allowedYNU.has(raw?.productVisible) ? raw.productVisible : "uncertain";
  const defectVisible = allowedYNU.has(raw?.defectVisible) ? raw.defectVisible : "uncertain";
  const relevance = allowedRel.has(raw?.relevance) ? raw.relevance : "uncertain";
  const imageClass = allowedCls.has(raw?.imageClass) ? raw.imageClass : "unreadable";
  const reasoning = typeof raw?.reasoning === "string" ? raw.reasoning.slice(0, 500) : "";

  return { productVisible, defectVisible, relevance, imageClass, reasoning };
};

// Read the uploaded image from disk as base64 + mime type.
const readImageBytes = (file) => {
  if (!file) return null;
  const absPath = path.isAbsolute(file.path)
    ? file.path
    : path.join(process.cwd(), file.path);
  if (!fs.existsSync(absPath)) return null;
  const bytes = fs.readFileSync(absPath);
  const mime = file.mimetype || "image/jpeg";
  return {
    mime,
    base64: bytes.toString("base64"),
    dataUrl: `data:${mime};base64,${bytes.toString("base64")}`,
  };
};

// Strip accidental code-fences and parse JSON, returning null on failure.
const safeJsonParse = (text) => {
  try {
    const cleaned = String(text || "").trim().replace(/^```json\s*|```$/g, "");
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
};

const buildPromptParts = ({ reason, productName }) => {
  const stated = (productName || "unspecified").trim();

  const systemPrompt = [
    "You are a STRICT e-commerce return evidence auditor.",
    "You receive ONE customer-submitted image, the STATED return reason, and the STATED product name.",
    "Your job: judge whether the image actually shows THE EXACT STATED PRODUCT.",
    "",
    "Reply ONLY with minified JSON, no prose, no code fences.",
    "Schema:",
    "{",
    '  "productVisible": "yes" | "no" | "uncertain",',
    '  "defectVisible":  "yes" | "no" | "uncertain",',
    '  "relevance":      "relevant" | "irrelevant" | "uncertain",',
    '  "imageClass":     "product_with_defect" | "product_no_defect" | "irrelevant_scene" | "unreadable",',
    '  "reasoning":      "one short sentence"',
    "}",
    "",
    "CRITICAL RULES — READ CAREFULLY:",
    '1. "productVisible" = "yes" ONLY when the EXACT stated product type appears in the image.',
    '   - If the user states "mouse" but the image shows a keyboard → productVisible: "no".',
    '   - If the user states "headphone" but the image shows a mouse → productVisible: "no".',
    '   - If the user states "phone" but the image shows a laptop → productVisible: "no".',
    '   - If the user states "shirt" but the image shows shoes → productVisible: "no".',
    '   - Do NOT treat "any product visible" as a match. It MUST be the SAME product category as stated.',
    '2. When productVisible is "no" due to a mismatched product type:',
    '   - relevance MUST be "irrelevant".',
    '   - imageClass MUST be "irrelevant_scene".',
    '3. "irrelevant_scene" = scenery, people, pets, unrelated objects, OR a product of a different type than stated.',
    '4. "product_no_defect" = the EXACT stated product is visible AND looks perfectly fine / no damage.',
    '5. "product_with_defect" = the EXACT stated product is visible AND damage/defect is clearly visible.',
    '6. "unreadable" = image is blurry, blank, black, or truly impossible to interpret.',
    "",
    "DECISION CHECKLIST (follow in order):",
    "  (a) Identify what is in the image in 2-3 words (e.g., 'mechanical keyboard', 'running shoe').",
    "  (b) Compare that to the stated product name.",
    "  (c) If they are different product categories → productVisible:no, relevance:irrelevant, imageClass:irrelevant_scene.",
    "  (d) Only if they match, then evaluate defectVisible against the stated reason.",
  ].join("\n");

  const userText = [
    `STATED PRODUCT: "${stated}".`,
    `STATED RETURN REASON: "${reason || "unspecified"}".`,
    `TASK: First identify what the image actually shows. Then compare it to the STATED PRODUCT "${stated}".`,
    `If the image does NOT show a "${stated}" (or a close synonym of it), set productVisible:"no", relevance:"irrelevant", imageClass:"irrelevant_scene".`,
    "Respond with the JSON object only.",
  ].join(" ");

  return { systemPrompt, userText };
};

// ---- Gemini (Google) vision ----
// Uses the REST v1beta generateContent endpoint. No SDK required — pure axios.
// Docs: https://ai.google.dev/api/generate-content
//
// All good models live on v1beta. v1 uses snake_case field names and would
// reject our camelCase body — we don't need v1 because v1beta has 2.5-flash.
// Order: newer low-quota models first (their free-tier quotas are separate
// from gemini-2.0-flash which new projects often have limit=0 on).
const GEMINI_MODEL_CANDIDATES = [
  { model: "gemini-2.5-flash", version: "v1beta" },
  { model: "gemini-2.5-flash-lite", version: "v1beta" },
  { model: "gemini-flash-latest", version: "v1beta" },
  { model: "gemini-flash-lite-latest", version: "v1beta" },
  { model: "gemini-2.0-flash-lite", version: "v1beta" },
  { model: "gemini-2.0-flash", version: "v1beta" },
  { model: "gemini-2.5-pro", version: "v1beta" },
  { model: "gemini-pro-latest", version: "v1beta" },
];

let cachedGeminiChoice = null; // { model, version }

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

const callGeminiOnce = async ({ apiKey, model, version, body }) => {
  const url = `https://generativelanguage.googleapis.com/${version}/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  // Gemini's free tier occasionally returns 503 "UNAVAILABLE" / "high demand".
  // It's transient — retry with a short backoff before giving up on this model
  // so a Google-side hiccup doesn't flip the whole UI to "verification off".
  const maxAttempts = 3;
  const backoffMs = [600, 1500]; // waits between retry 1->2 and 2->3

  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await axios.post(url, body, {
        headers: { "Content-Type": "application/json" },
        timeout: 30000,
      });
      return response.data;
    } catch (err) {
      const status = err.response?.status;
      const isTransient =
        status === 503 || status === 429 || status === 500 || status === 504;
      lastErr = err;
      if (!isTransient || attempt === maxAttempts) throw err;
      console.warn(
        `[imageSemantic] Gemini ${status} on "${model}" attempt ${attempt}/${maxAttempts} — retrying in ${backoffMs[attempt - 1]}ms`
      );
      await sleep(backoffMs[attempt - 1]);
    }
  }
  throw lastErr;
};

const analyzeWithGemini = async ({ image, reason, productName }) => {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  const envModel = (process.env.GEMINI_VISION_MODEL || process.env.GEMINI_MODEL || "").trim();

  // Reject the literal placeholder so we never make a doomed call.
  if (!apiKey || apiKey.includes("your_key_here") || apiKey.length < 15) {
    throw new Error("GEMINI_API_KEY not configured");
  }

  const { systemPrompt, userText } = buildPromptParts({ reason, productName });

  const bodyBase = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [
      {
        role: "user",
        parts: [
          { text: userText },
          { inlineData: { mimeType: image.mime || "image/jpeg", data: image.base64 } },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      // gemini-2.5-* spends "thinking" tokens inside this budget before it
      // even starts writing JSON — 400 was enough for easy cases but got
      // truncated on hard ones. Bump to 2048 AND disable thinking so the
      // full token budget goes to the visible response.
      maxOutputTokens: 2048,
      responseMimeType: "application/json",
      thinkingConfig: { thinkingBudget: 0 },
    },
  };

  // Build the probe order: cached winner → env override (on v1beta) → candidates.
  const order = [];
  const push = (c) => {
    if (!c || !c.model) return;
    const key = `${c.version}|${c.model}`;
    if (!order.some((x) => `${x.version}|${x.model}` === key)) order.push(c);
  };
  push(cachedGeminiChoice);
  // We ONLY use v1beta — v1 uses snake_case bodies and would 400.
  if (envModel) push({ model: envModel, version: "v1beta" });
  GEMINI_MODEL_CANDIDATES.forEach(push);

  let data = null;
  let usedChoice = null;
  let lastErr = null;

  for (const choice of order) {
    try {
      data = await callGeminiOnce({
        apiKey,
        model: choice.model,
        version: choice.version,
        body: bodyBase,
      });
      usedChoice = choice;
      const changed =
        !cachedGeminiChoice ||
        cachedGeminiChoice.model !== choice.model ||
        cachedGeminiChoice.version !== choice.version;
      if (changed) {
        console.log(
          `[imageSemantic] Gemini model "${choice.model}" on ${choice.version} accepted — caching for this process.`
        );
        cachedGeminiChoice = choice;
      }
      break;
    } catch (err) {
      const status = err.response?.status;
      const payload = err.response?.data;
      const payloadStr = JSON.stringify(payload);

      const isQuota = status === 429 && payloadStr.includes("RESOURCE_EXHAUSTED");
      const isNotFound =
        status === 404 ||
        (status === 400 && payloadStr.toLowerCase().includes("model"));
      // Also keep probing on schema errors (INVALID_ARGUMENT) — they mean
      // the env override uses a different API version than we sent.
      const isSchemaError =
        status === 400 && payloadStr.includes("INVALID_ARGUMENT");

      if (isQuota || isNotFound || isSchemaError) {
        console.warn(
          `[imageSemantic] Gemini "${choice.model}" on ${choice.version} unavailable (status=${status}) — trying next.`
        );
        lastErr = err;
        continue;
      }

      console.error(
        `[imageSemantic] Gemini HTTP error — model=${choice.model} version=${choice.version} status=${status} body=${payloadStr} message=${err.message}`
      );
      throw new Error(
        `Gemini API call failed (status ${status ?? "n/a"}): ${err.message}`
      );
    }
  }

  if (!data) {
    const status = lastErr?.response?.status;
    const payloadStr = JSON.stringify(lastErr?.response?.data || {});
    const attempted = order.map((c) => `${c.version}/${c.model}`).join(", ");
    console.error(
      `[imageSemantic] NO Gemini model accepted our request. Tried: ${attempted}. Last status=${status} body=${payloadStr}`
    );
    throw new Error(
      "Every Gemini vision model returned quota/not-found. See server log for details."
    );
  }

  const text =
    data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
  console.log(
    `[imageSemantic] Gemini raw response (model=${usedChoice.model}, version=${usedChoice.version}):`,
    text
  );

  const parsed = safeJsonParse(text);
  if (!parsed) throw new Error("Gemini returned non-JSON output");

  const normalized = normalize(parsed);
  console.log(
    `[imageSemantic] Gemini verdict — stated="${productName}" | productVisible=${normalized.productVisible} | defectVisible=${normalized.defectVisible} | relevance=${normalized.relevance} | class=${normalized.imageClass} | reasoning="${normalized.reasoning}"`
  );
  return { ...normalized, source: "gemini", model: usedChoice.model };
};

// ---- Grok (xAI) vision ----
// xAI exposes an OpenAI-compatible REST endpoint, so we use raw axios and
// the standard chat-completions shape with an image_url content part.
// Docs: https://docs.x.ai/docs/guides/image-understanding
//
// Model names on xAI change periodically. We try the env override first,
// then a list of known-good vision-capable Grok models. Whichever one
// answers gets cached in memory for the rest of the process so we don't
// keep probing bad names.
const GROK_MODEL_CANDIDATES = [
  "grok-2-vision-1212",
  "grok-2-vision-latest",
  "grok-2-vision",
  "grok-vision-beta",
  "grok-4-fast",
  "grok-4",
  "grok-3",
];

let cachedWorkingModel = null;

const callGrokOnce = async ({ apiKey, baseUrl, model, body }) => {
  const response = await axios.post(
    `${baseUrl}/chat/completions`,
    { ...body, model },
    {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      timeout: 30000,
    }
  );
  return response.data;
};

const analyzeWithGrok = async ({ image, reason, productName }) => {
  const apiKey = (process.env.XAI_API_KEY || "").trim();
  const baseUrl = (process.env.XAI_BASE_URL || "https://api.x.ai/v1").trim();
  const envModel = (process.env.XAI_VISION_MODEL || "").trim();
  if (!apiKey) throw new Error("XAI_API_KEY not configured");

  const { systemPrompt, userText } = buildPromptParts({ reason, productName });

  // Build the request body once; only the "model" key varies per attempt.
  const bodyBase = {
    temperature: 0.1,
    max_tokens: 300,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemPrompt },
      {
        role: "user",
        content: [
          { type: "text", text: userText },
          { type: "image_url", image_url: { url: image.dataUrl, detail: "high" } },
        ],
      },
    ],
  };

  // Build the probe order: cached working model first, then env override,
  // then the known list — deduplicated.
  const order = [];
  const push = (m) => {
    if (m && !order.includes(m)) order.push(m);
  };
  push(cachedWorkingModel);
  push(envModel);
  GROK_MODEL_CANDIDATES.forEach(push);

  let data = null;
  let lastErr = null;
  let usedModel = null;

  for (const model of order) {
    try {
      data = await callGrokOnce({ apiKey, baseUrl, model, body: bodyBase });
      usedModel = model;
      if (cachedWorkingModel !== model) {
        console.log(
          `[imageSemantic] Grok model "${model}" accepted — caching for this process.`
        );
        cachedWorkingModel = model;
      }
      break;
    } catch (err) {
      const status = err.response?.status;
      const payload = err.response?.data;
      const payloadStr = JSON.stringify(payload);
      const isModelNotFound =
        status === 400 &&
        typeof payloadStr === "string" &&
        payloadStr.toLowerCase().includes("model not found");
      if (isModelNotFound) {
        console.warn(
          `[imageSemantic] Grok model "${model}" not available on this account — trying next.`
        );
        lastErr = err;
        continue; // try next candidate
      }
      // Anything else (auth, rate-limit, network) — stop probing, surface it.
      console.error(
        `[imageSemantic] Grok HTTP error — status=${status} body=${payloadStr} message=${err.message}`
      );
      throw new Error(
        `Grok API call failed (status ${status ?? "n/a"}): ${err.message}`
      );
    }
  }

  if (!data) {
    console.error(
      "[imageSemantic] NO Grok vision model accepted our request. Candidates tried: " +
        order.join(", ")
    );
    throw new Error(
      "No available Grok vision model — every candidate returned 'Model not found'. Check xAI console for your account's vision model name and set XAI_VISION_MODEL in .env."
    );
  }

  const text = data?.choices?.[0]?.message?.content || "";
  console.log(
    `[imageSemantic] Grok raw response (model=${usedModel}):`,
    text
  );
  const parsed = safeJsonParse(text);
  if (!parsed) throw new Error("Grok returned non-JSON output");

  const normalized = normalize(parsed);
  console.log(
    `[imageSemantic] Grok verdict — stated="${productName}" | productVisible=${normalized.productVisible} | defectVisible=${normalized.defectVisible} | relevance=${normalized.relevance} | class=${normalized.imageClass} | reasoning="${normalized.reasoning}"`
  );
  return { ...normalized, source: "grok", model: usedModel };
};

// ---- OpenAI vision (fallback) ----
const analyzeWithOpenAI = async ({ image, reason, productName }) => {
  const apiKey = (process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey || !OpenAI) throw new Error("OPENAI_API_KEY not configured");

  const client = new OpenAI({ apiKey });
  const model = (process.env.OPENAI_MODEL || "gpt-4o-mini").trim();

  const { systemPrompt, userText } = buildPromptParts({ reason, productName });

  const response = await client.responses.create({
    model,
    input: [
      { role: "system", content: systemPrompt },
      {
        role: "user",
        content: [
          { type: "input_text", text: userText },
          { type: "input_image", image_url: image.dataUrl },
        ],
      },
    ],
  });

  const text = response.output_text || "";
  const parsed = safeJsonParse(text);
  if (!parsed) throw new Error("OpenAI returned non-JSON output");

  return { ...normalize(parsed), source: "openai", model };
};

// Boot-time diagnostic so you can verify from the server terminal that
// every vision provider is (or isn't) loaded. If all three say false,
// you forgot to restart the server after editing .env.
(() => {
  const maskKey = (k) =>
    k ? `${k.slice(0, 6)}...${k.slice(-4)}` : "(empty)";

  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const geminiOk =
    !!geminiKey && !geminiKey.includes("your_key_here") && geminiKey.length >= 15;
  const grokKey = (process.env.XAI_API_KEY || "").trim();
  const openaiKey = (process.env.OPENAI_API_KEY || "").trim();

  console.log(
    `[imageSemantic] Boot check — Gemini configured=${geminiOk}, key=${maskKey(
      geminiKey
    )}, model=${process.env.GEMINI_MODEL || "gemini-2.0-flash"}`
  );
  console.log(
    `[imageSemantic] Boot check — Grok   configured=${!!grokKey}, key=${maskKey(
      grokKey
    )}, model=${process.env.XAI_VISION_MODEL || "(default)"}`
  );
  console.log(
    `[imageSemantic] Boot check — OpenAI configured=${!!openaiKey}, key=${maskKey(
      openaiKey
    )}`
  );
})();

// ---- Public entry ----
const analyzeImageSemantics = async ({ file, reason, productName }) => {
  if (!file) {
    console.warn("[imageSemantic] No file received — skipping analysis.");
    return uncertainResult("No image uploaded.");
  }

  const image = readImageBytes(file);
  if (!image) {
    console.warn("[imageSemantic] Could not read file from disk.");
    return uncertainResult("Could not read uploaded file from disk.");
  }

  // If the caller forgot to pass a product name, we can't run the mismatch
  // check reliably — flag it loudly in the terminal.
  if (!productName || !String(productName).trim()) {
    console.warn(
      "[imageSemantic] productName is EMPTY — mismatch detection cannot work. Check client payload."
    );
  }

  // 1) Try Gemini first — free tier, most reliable for academic projects.
  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const geminiUsable =
    !!geminiKey && !geminiKey.includes("your_key_here") && geminiKey.length >= 15;
  if (geminiUsable) {
    console.log(
      `[imageSemantic] Sending to Gemini — stated product="${productName}", reason="${reason}"`
    );
    try {
      const result = await analyzeWithGemini({ image, reason, productName });
      console.log("[imageSemantic] Final verdict:", JSON.stringify(result));
      return { analyzed: true, ...result };
    } catch (error) {
      console.error(`[imageSemantic] Gemini FAILED — ${error.message}`);
      // Fall through to Grok.
    }
  } else {
    console.warn(
      "[imageSemantic] GEMINI_API_KEY not set (or still a placeholder) — skipping Gemini."
    );
  }

  // 2) Try Grok (xAI) — skipped if team has no credits.
  if ((process.env.XAI_API_KEY || "").trim()) {
    console.log(
      `[imageSemantic] Sending to Grok — stated product="${productName}", reason="${reason}"`
    );
    try {
      const result = await analyzeWithGrok({ image, reason, productName });
      console.log("[imageSemantic] Final verdict:", JSON.stringify(result));
      return { analyzed: true, ...result };
    } catch (error) {
      console.error(`[imageSemantic] Grok FAILED — ${error.message}`);
      // Fall through to OpenAI (if configured) or uncertain.
    }
  } else {
    console.warn(
      "[imageSemantic] XAI_API_KEY not set — skipping Grok. Did you restart the server after editing .env?"
    );
  }

  // 2) Fall back to OpenAI if configured
  if ((process.env.OPENAI_API_KEY || "").trim() && OpenAI) {
    try {
      const result = await analyzeWithOpenAI({ image, reason, productName });
      return { analyzed: true, ...result };
    } catch (error) {
      console.warn(`[imageSemantic] OpenAI failed: ${error.message}`);
    }
  }

  // 3) Safe fallback — admin still sees the return, just without AI verdict
  return uncertainResult(
    "No vision provider configured (set XAI_API_KEY for Grok) — skipped semantic check."
  );
};

module.exports = { analyzeImageSemantics };
