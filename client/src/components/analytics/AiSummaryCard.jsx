// AiSummaryCard — fetches the AI-generated analytics briefing on mount,
// with a manual "Regenerate" button that busts the server-side cache.
// Renders minimal markdown (bold labels, paragraph breaks) without a
// heavy dependency — matches the dark design of the rest of the dashboard.

import { useEffect, useState } from "react";
import api from "../../services/api";

// Tiny inline-markdown renderer — supports **bold** and paragraph breaks.
// Intentionally bounded to the narrow formatting the server emits.
const renderInlineMarkdown = (text) => {
  if (!text) return null;

  const paragraphs = text.split(/\n{2,}/);

  return paragraphs.map((para, pIdx) => {
    const pieces = [];
    let rest = para;
    let keyIdx = 0;

    while (rest.length) {
      const match = rest.match(/\*\*(.+?)\*\*/);
      if (!match) {
        pieces.push(<span key={`t-${pIdx}-${keyIdx++}`}>{rest}</span>);
        break;
      }
      const before = rest.slice(0, match.index);
      if (before) pieces.push(<span key={`t-${pIdx}-${keyIdx++}`}>{before}</span>);
      pieces.push(
        <strong key={`b-${pIdx}-${keyIdx++}`} className="font-semibold text-white">
          {match[1]}
        </strong>
      );
      rest = rest.slice(match.index + match[0].length);
    }

    return (
      <p key={`p-${pIdx}`} className="text-zinc-300 leading-relaxed">
        {pieces}
      </p>
    );
  });
};

const sourceBadge = (source) => {
  if (source === "openai") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/20">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        OpenAI
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-700/40 px-3 py-1 text-xs font-semibold text-zinc-300 ring-1 ring-zinc-600/40">
      <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
      Rule-based
    </span>
  );
};

const AiSummaryCard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    try {
      setError("");
      const response = await api.get("/analytics/ai-summary");
      setData(response.data);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load AI summary.");
    } finally {
      setLoading(false);
    }
  };

  const regenerate = async () => {
    setRegenerating(true);
    try {
      setError("");
      const response = await api.post("/analytics/ai-summary/regenerate");
      setData(response.data);
    } catch (err) {
      setError(err.response?.data?.message || "Could not regenerate AI summary.");
    } finally {
      setRegenerating(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const generatedAt = data?.generatedAt
    ? new Date(data.generatedAt).toLocaleString()
    : null;

  return (
    <section className="app-card p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white">AI Analytics Summary</h2>
          <p className="mt-2 max-w-2xl text-zinc-400">
            Analyst-style briefing generated from live aggregates: top risk patterns,
            risky customers and products, and trend observations.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {data && sourceBadge(data.source)}
          <button
            onClick={regenerate}
            disabled={regenerating || loading}
            className="rounded-2xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-red-950/30 hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {regenerating ? "Regenerating..." : "Regenerate"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-8 text-zinc-400">
          Generating analytics summary...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6 text-red-300">
          {error}
        </div>
      ) : data?.summary ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-6">
          <div className="space-y-4">{renderInlineMarkdown(data.summary)}</div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-4 text-xs text-zinc-500">
            <span>
              {data.cached ? "Cached result" : "Freshly generated"}
              {generatedAt ? ` · ${generatedAt}` : ""}
            </span>
            {data.model && <span>Model: {data.model}</span>}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-8 text-zinc-400">
          No summary available.
        </div>
      )}
    </section>
  );
};

export default AiSummaryCard;
