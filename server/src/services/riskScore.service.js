// FILE LOCATION: server/src/services/riskScore.service.js
// MODULE 2 — Return Risk Score Engine (updated)
//
// WHAT CHANGED:
//   Now accepts evidenceDecision and claimSupport from the evidence analysis.
//   If evidence is auto-filtered or unsupported, risk is forced to maximum.
//   If evidence is well-supported, slight score reduction is applied.

const calculateRiskScore = ({
  previousReturnCount,  // total lifetime returns (non-cancelled)
  recentReturnCount,    // returns in the last 90 days
  productType,          // "electronics" | "fashion" | etc.
  reason,               // "Damaged" | "Defective" | etc.
  imageQualityScore,    // 0–100 technical score from evidence analysis
  evidenceDecision,     // "pass" | "review" | "auto-filter" — NEW
  claimSupport,         // "supported" | "unsupported" | "uncertain" — NEW
}) => {
  let score = 0;
  const factors = [];

  // ── Lifetime return history ────────────────────────────────────────────────
  if (previousReturnCount >= 5) {
    score += 30;
    factors.push("Customer has a high lifetime return count.");
  } else if (previousReturnCount >= 3) {
    score += 20;
    factors.push("Customer has a moderate lifetime return count.");
  } else if (previousReturnCount >= 1) {
    score += 8;
    factors.push("Customer has prior return history.");
  }

  // ── Recent return frequency (last 90 days) ─────────────────────────────────
  if (recentReturnCount >= 3) {
    score += 25;
    factors.push("Customer returned 3 or more items in the past 90 days.");
  } else if (recentReturnCount >= 2) {
    score += 15;
    factors.push("Customer returned 2 items recently.");
  }

  // ── Product type risk ──────────────────────────────────────────────────────
  if (productType === "electronics") {
    score += 18;
    factors.push("Electronics carry elevated return risk.");
  } else if (productType === "fashion") {
    score += 10;
    factors.push("Fashion items show recurring return patterns.");
  }

  // ── Return reason risk ─────────────────────────────────────────────────────
  if (reason === "Wrong Product") {
    score += 18;
    factors.push("Wrong product claims require order record verification.");
  } else if (reason === "Other") {
    score += 15;
    factors.push("Vague reason increases need for manual review.");
  } else if (reason === "Defective") {
    score += 10;
    factors.push("Defective claims require supporting evidence.");
  } else if (reason === "Damaged") {
    score += 6;
    factors.push("Damaged claims require evidence validation.");
  } else if (reason === "Size Issue") {
    score += 5;
    factors.push("Size issues typically carry lower fraud risk.");
  }

  // ── Image technical quality penalty ───────────────────────────────────────
  if (imageQualityScore === 0) {
    score += 30;
    factors.push("No usable evidence image submitted.");
  } else if (imageQualityScore < 40) {
    score += 30;
    factors.push("Evidence image quality is very poor.");
  } else if (imageQualityScore < 60) {
    score += 18;
    factors.push("Evidence image quality is below acceptable level.");
  } else if (imageQualityScore < 75) {
    score += 8;
    factors.push("Evidence image quality is only moderately clear.");
  }

  // ── NEW: Evidence decision modifier ───────────────────────────────────────
  // This is the key upgrade — we now factor in whether the evidence actually
  // supports the claim, not just whether the image is technically good.

  if (evidenceDecision === "auto-filter" || claimSupport === "unsupported") {
    // Evidence is clearly invalid or unsupported — force maximum risk
    // (this also ensures the record is marked Auto Filtered in the controller)
    score = 100;
    factors.push("Evidence was automatically rejected: claim not supported by image.");
  } else if (claimSupport === "uncertain" || evidenceDecision === "review") {
    // Uncertain — add moderate penalty
    score += 12;
    factors.push("Evidence is uncertain — admin review required.");
  } else if (claimSupport === "supported" && evidenceDecision === "pass") {
    // Evidence is good — apply a small score reduction as reward for proper documentation
    score = Math.max(0, score - 10);
    factors.push("Evidence clearly supports the stated return reason.");
  }

  score = Math.min(score, 100); // cap at 100

  let level = "Low";
  if (score >= 75)      level = "High";
  else if (score >= 40) level = "Medium";

  return { score, level, factors };
};

module.exports = { calculateRiskScore };