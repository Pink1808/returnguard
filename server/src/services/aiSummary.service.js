// services/aiSummary.service.js — aggregates return data and produces a short
// analyst-style summary.
//
// Provider priority at runtime:
//   1) Gemini (Google AI Studio — free tier, no credit card)
//   2) OpenAI Responses API
//   3) Deterministic rule-based summary (no network, always works)
//
// The first provider whose key is set and whose call succeeds wins. If both
// AI providers fail, the dashboard still renders because the rule-based path
// never depends on external APIs.
//
// Cached for 15 min to keep latency low and stay inside free-tier quotas.

const axios = require("axios");
const OpenAI = require("openai");
const ReturnRequest = require("../models/ReturnRequest");

// ---- Config ----
const CACHE_TTL_MS = 15 * 60 * 1000;

const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || "").trim();
const GEMINI_MODEL = (process.env.GEMINI_MODEL || "gemini-2.0-flash").trim();

const OPENAI_API_KEY = (process.env.OPENAI_API_KEY || "").trim();
const OPENAI_MODEL = (process.env.OPENAI_MODEL || "gpt-4o-mini").trim();

let openaiClient = null;
const getOpenAiClient = () => {
  if (!OPENAI_API_KEY) return null;
  if (!openaiClient) openaiClient = new OpenAI({ apiKey: OPENAI_API_KEY });
  return openaiClient;
};

// ---- Cache ----
const cache = {
  value: null,
  expiresAt: 0,
};

const readCache = () => {
  if (!cache.value) return null;
  if (Date.now() > cache.expiresAt) return null;
  return cache.value;
};

const writeCache = (value) => {
  cache.value = value;
  cache.expiresAt = Date.now() + CACHE_TTL_MS;
};

const clearCache = () => {
  cache.value = null;
  cache.expiresAt = 0;
};

// ---- Data gathering ----
// Collect the same aggregates the dashboard already uses so the AI summary
// never contradicts the visible charts.
const gatherStats = async () => {
  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

  const [totalsAgg, reasonAgg, productAgg, customerAgg, trendAgg] = await Promise.all([
    ReturnRequest.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          avgRisk: { $avg: "$risk.score" },
          highRisk: { $sum: { $cond: [{ $eq: ["$risk.level", "High"] }, 1, 0] } },
          approved: { $sum: { $cond: [{ $eq: ["$status", "Approved"] }, 1, 0] } },
          rejected: { $sum: { $cond: [{ $eq: ["$status", "Rejected"] }, 1, 0] } },
          underReview: { $sum: { $cond: [{ $eq: ["$status", "Under Review"] }, 1, 0] } },
        },
      },
    ]),
    ReturnRequest.aggregate([
      { $group: { _id: "$reason", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    ReturnRequest.aggregate([
      { $match: { productSku: { $ne: "" } } },
      {
        $group: {
          _id: "$productSku",
          productName: { $first: "$productName" },
          totalReturns: { $sum: 1 },
          avgRisk: { $avg: "$risk.score" },
        },
      },
      { $sort: { totalReturns: -1, avgRisk: -1 } },
      { $limit: 5 },
    ]),
    ReturnRequest.aggregate([
      {
        $group: {
          _id: "$customer",
          totalReturns: { $sum: 1 },
          avgRisk: { $avg: "$risk.score" },
          recentReturns: {
            $sum: { $cond: [{ $gte: ["$createdAt", ninetyDaysAgo] }, 1, 0] },
          },
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "customerInfo",
        },
      },
      { $unwind: "$customerInfo" },
      {
        $project: {
          _id: 0,
          customerName: "$customerInfo.name",
          customerEmail: "$customerInfo.email",
          totalReturns: 1,
          avgRisk: { $round: ["$avgRisk", 2] },
          recentReturns: 1,
        },
      },
      { $sort: { avgRisk: -1, totalReturns: -1 } },
      { $limit: 5 },
    ]),
    ReturnRequest.aggregate([
      {
        $group: {
          _id: { year: { $year: "$createdAt" }, month: { $month: "$createdAt" } },
          totalReturns: { $sum: 1 },
          avgRisk: { $avg: "$risk.score" },
        },
      },
      { $sort: { "_id.year": -1, "_id.month": -1 } },
      { $limit: 6 },
    ]),
  ]);

  const totals = totalsAgg[0] || {
    total: 0,
    avgRisk: 0,
    highRisk: 0,
    approved: 0,
    rejected: 0,
    underReview: 0,
  };

  return {
    totals: {
      total: totals.total,
      avgRisk: Number((totals.avgRisk || 0).toFixed(2)),
      highRisk: totals.highRisk,
      approved: totals.approved,
      rejected: totals.rejected,
      underReview: totals.underReview,
    },
    topReasons: reasonAgg.slice(0, 5).map((r) => ({ reason: r._id, count: r.count })),
    topRiskyProducts: productAgg.map((p) => ({
      sku: p._id,
      productName: p.productName,
      totalReturns: p.totalReturns,
      avgRisk: Number((p.avgRisk || 0).toFixed(2)),
    })),
    topRiskyCustomers: customerAgg,
    recentTrend: trendAgg
      .reverse()
      .map((t) => ({
        year: t._id.year,
        month: t._id.month,
        totalReturns: t.totalReturns,
        avgRisk: Number((t.avgRisk || 0).toFixed(2)),
      })),
  };
};

// ---- Shared prompts ----
const buildSystemPrompt = () =>
  [
    "You are a senior retail analytics analyst for an e-commerce return-risk platform.",
    "Given aggregate return-statistics JSON, produce a concise, professional briefing (4-6 short paragraphs).",
    "Use markdown with bold labels like **Overview:**, **Top reasons:**, **Risky products:**, **Risky customers:**, **Trend:**.",
    "Ground every claim in the numbers provided. Do not invent customer names, SKUs, or percentages that aren't in the data.",
    "If the dataset is empty, say so plainly in one sentence and stop.",
  ].join(" ");

const buildUserPrompt = (stats) =>
  [
    "Aggregate return statistics (last 90 days window for 'recentReturns'):",
    "```json",
    JSON.stringify(stats, null, 2),
    "```",
    "Write the briefing now.",
  ].join("\n");

// ---- Fallback (rule-based) summary ----
const ruleBasedSummary = (stats) => {
  const t = stats.totals;
  const lines = [];

  lines.push(`**Overview:** ${t.total} total returns with an average risk score of ${t.avgRisk}. ${t.highRisk} are classified as High risk, ${t.underReview} are under manual review, ${t.approved} approved and ${t.rejected} rejected.`);

  if (stats.topReasons.length) {
    const reasonPhrase = stats.topReasons
      .slice(0, 3)
      .map((r) => `${r.reason} (${r.count})`)
      .join(", ");
    lines.push(`**Top return reasons:** ${reasonPhrase}. The dominant reason is "${stats.topReasons[0].reason}" — worth investigating root cause with product and supplier teams.`);
  }

  if (stats.topRiskyProducts.length) {
    const hot = stats.topRiskyProducts[0];
    lines.push(`**Risky products:** "${hot.productName}" (SKU ${hot.sku}) leads with ${hot.totalReturns} returns and an average risk score of ${hot.avgRisk}. Consider a deeper SKU-level quality audit.`);
  }

  if (stats.topRiskyCustomers.length) {
    const risky = stats.topRiskyCustomers[0];
    lines.push(`**Risky customers:** ${risky.customerName} shows the highest average risk (${risky.avgRisk}) across ${risky.totalReturns} returns (${risky.recentReturns} in the last 90 days). Flag for fraud watchlist if pattern persists.`);
  }

  if (stats.recentTrend.length >= 2) {
    const latest = stats.recentTrend[stats.recentTrend.length - 1];
    const prior = stats.recentTrend[stats.recentTrend.length - 2];
    const delta = latest.totalReturns - prior.totalReturns;
    const direction = delta > 0 ? "up" : delta < 0 ? "down" : "flat";
    lines.push(`**Trend:** Return volume is ${direction}${delta === 0 ? "" : ` by ${Math.abs(delta)}`} month-over-month (latest: ${latest.totalReturns}). Average risk is ${latest.avgRisk >= prior.avgRisk ? "holding or rising" : "easing"}.`);
  }

  if (!stats.totals.total) {
    return {
      summary: "No return data is available yet. Once customers begin submitting returns, the summary will highlight risky patterns, repeat offenders, and trend shifts.",
      source: "rule-based",
    };
  }

  return {
    summary: lines.join("\n\n"),
    source: "rule-based",
  };
};

// ---- Gemini-backed summary ----
// Uses the REST endpoint directly (no extra SDK dependency). Works with the
// free tier: https://aistudio.google.com/app/apikey
const geminiSummary = async (stats) => {
  if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY not configured");

  const systemPrompt = buildSystemPrompt();
  const userPrompt = buildUserPrompt(stats);

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

  const body = {
    // Gemini merges the system prompt via a dedicated field (v1beta supports it)
    systemInstruction: {
      role: "system",
      parts: [{ text: systemPrompt }],
    },
    contents: [
      {
        role: "user",
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 800,
    },
  };

  const { data } = await axios.post(url, body, {
    headers: { "Content-Type": "application/json" },
    timeout: 15000,
  });

  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || "")
    .join("\n")
    .trim();

  if (!text) throw new Error("Gemini returned no text");

  return { summary: text, source: "gemini", model: GEMINI_MODEL };
};

// ---- OpenAI-backed summary ----
const openAiSummary = async (stats) => {
  const client = getOpenAiClient();
  if (!client) throw new Error("OPENAI_API_KEY not configured");

  const systemPrompt = buildSystemPrompt();
  const userPrompt = buildUserPrompt(stats);

  const response = await client.responses.create({
    model: OPENAI_MODEL,
    input: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });

  const text =
    response.output_text ||
    response.output
      ?.flatMap((o) => o.content || [])
      ?.map((c) => c.text?.value || c.text || "")
      ?.join("\n")
      ?.trim();

  if (!text) throw new Error("OpenAI returned no text");

  return { summary: text, source: "openai", model: OPENAI_MODEL };
};

// ---- Public API ----
const getAiSummary = async ({ forceRefresh = false } = {}) => {
  if (!forceRefresh) {
    const cached = readCache();
    if (cached) return { ...cached, cached: true };
  }

  const stats = await gatherStats();

  // Provider priority chain — first success wins, failures cascade to next.
  let result = null;

  if (GEMINI_API_KEY) {
    try {
      result = await geminiSummary(stats);
    } catch (error) {
      console.error("[aiSummary] Gemini failed, trying next provider:", error.message);
    }
  }

  if (!result && OPENAI_API_KEY) {
    try {
      result = await openAiSummary(stats);
    } catch (error) {
      console.error("[aiSummary] OpenAI failed, falling back to rule-based:", error.message);
    }
  }

  if (!result) {
    result = ruleBasedSummary(stats);
  }

  const payload = {
    ...result,
    stats,
    generatedAt: new Date().toISOString(),
    cached: false,
  };

  writeCache(payload);
  return payload;
};

module.exports = {
  getAiSummary,
  clearCache,
  // exported for tests / debugging
  _internals: { gatherStats, ruleBasedSummary },
};
