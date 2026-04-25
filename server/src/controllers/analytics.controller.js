const ReturnRequest = require("../models/ReturnRequest"); // import return request model
const XLSX = require("xlsx"); // import xlsx package for Excel export
const { getAiSummary, clearCache: clearAiSummaryCache } = require("../services/aiSummary.service"); // ai summary service
const {
  sendReturnApprovedEmail,
  sendReturnRejectedEmail,
} = require("../services/email.service"); // email templates (for diagnostic test endpoint)

// MODULE 3: Return Trend Analytics
const getReturnTrendAnalytics = async (_req, res) => {
  try {
    const trends = await ReturnRequest.aggregate([
      {
        $group: {
          _id: {
            year: { $year: "$createdAt" },
            month: { $month: "$createdAt" },
          },
          totalReturns: { $sum: 1 },
          approvedCount: { $sum: { $cond: [{ $eq: ["$status", "Approved"] }, 1, 0] } },
          rejectedCount: { $sum: { $cond: [{ $eq: ["$status", "Rejected"] }, 1, 0] } },
          underReviewCount: { $sum: { $cond: [{ $eq: ["$status", "Under Review"] }, 1, 0] } },
          avgRiskScore: { $avg: "$risk.score" },
        },
      },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]);

    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    const formatted = trends.map((item) => ({
      label: `${monthNames[item._id.month - 1]} ${item._id.year}`,
      year: item._id.year,
      month: item._id.month,
      totalReturns: item.totalReturns,
      approvedCount: item.approvedCount,
      rejectedCount: item.rejectedCount,
      underReviewCount: item.underReviewCount,
      avgRiskScore: Number((item.avgRiskScore || 0).toFixed(2)),
    }));

    res.json(formatted);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// MODULE 3: Return Cost Impact Calculator
const getReturnCostImpact = async (_req, res) => {
  try {
    const items = await ReturnRequest.find({}); // load all returns

    const SHIPPING_COST_PER_RETURN = 120; // simple estimated shipping cost
    const PROCESSING_COST_PER_RETURN = 80; // simple estimated processing cost
    const AVERAGE_REFUND_COST = 350; // simple average refund exposure

    let totalShippingLoss = 0;
    let totalProcessingLoss = 0;
    let totalRefundLoss = 0;

    items.forEach((item) => {
      totalShippingLoss += SHIPPING_COST_PER_RETURN;
      totalProcessingLoss += PROCESSING_COST_PER_RETURN;

      if (["Approved", "Rejected", "Under Review"].includes(item.status)) {
        totalRefundLoss += AVERAGE_REFUND_COST;
      }
    });

    const totalReturnCost =
      totalShippingLoss + totalProcessingLoss + totalRefundLoss;

    res.json({
      totalReturns: items.length,
      shippingCostPerReturn: SHIPPING_COST_PER_RETURN,
      processingCostPerReturn: PROCESSING_COST_PER_RETURN,
      averageRefundCost: AVERAGE_REFUND_COST,
      totalShippingLoss,
      totalProcessingLoss,
      totalRefundLoss,
      totalReturnCost,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// MODULE 3: Carbon Footprint Estimator
const getCarbonFootprintEstimate = async (_req, res) => {
  try {
    const items = await ReturnRequest.find({
      status: "Approved", // carbon estimate mainly for approved routed returns
    });

    const EMISSION_FACTOR_PER_KM_KG = 0.12; // simplified CO2 factor

    let totalCarbonKg = 0; // total estimated carbon in kg
    let totalDistanceKm = 0; // total routed distance
    let totalWeightKg = 0; // total product weight

    items.forEach((item) => {
      const distanceKm = item.routing?.distanceKm || 0; // routed distance
      const weightKg = item.estimatedWeightKg || 1; // product weight or fallback
      const carbon = distanceKm * weightKg * EMISSION_FACTOR_PER_KM_KG; // simple formula

      totalDistanceKm += distanceKm;
      totalWeightKg += weightKg;
      totalCarbonKg += carbon;
    });

    res.json({
      approvedReturns: items.length, // approved routed items
      emissionFactor: EMISSION_FACTOR_PER_KM_KG, // formula constant
      totalDistanceKm: Number(totalDistanceKm.toFixed(2)), // total distance
      totalWeightKg: Number(totalWeightKg.toFixed(2)), // total weight
      totalCarbonKg: Number(totalCarbonKg.toFixed(2)), // total carbon estimate
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// MODULE 3: Supplier Performance Tracker (now with SUPPLIER-SIDE risk score)
// -----------------------------------------------------------------------
// Product Risk Dashboard was removed; risk is now computed per supplier
// using a weighted blend of:
//   - rejection rate (how often their returns are rejected)
//   - average customer risk score of their returns (proxy for fraud magnet)
//   - return volume (high-volume problem suppliers get penalised)
// Output includes an explicit `supplierRiskScore` (0-100) and `supplierRiskLevel`
// so the UI can render a graph + risk badge without any extra round trips.
const getSupplierPerformance = async (_req, res) => {
  try {
    const summary = await ReturnRequest.aggregate([
      {
        $group: {
          _id: "$supplierName", // group by supplier
          totalReturns: { $sum: 1 }, // total returns for supplier
          averageCustomerRisk: { $avg: "$risk.score" }, // avg risk of customers returning
          approvedCount: { $sum: { $cond: [{ $eq: ["$status", "Approved"] }, 1, 0] } },
          rejectedCount: { $sum: { $cond: [{ $eq: ["$status", "Rejected"] }, 1, 0] } },
          underReviewCount: { $sum: { $cond: [{ $eq: ["$status", "Under Review"] }, 1, 0] } },
        },
      },
      {
        $project: {
          _id: 0,
          supplierName: "$_id",
          totalReturns: 1,
          averageCustomerRisk: { $round: ["$averageCustomerRisk", 2] },
          approvedCount: 1,
          rejectedCount: 1,
          underReviewCount: 1,
        },
      },
      { $sort: { totalReturns: -1 } },
    ]);

    // Highest volume supplier sets the normalization ceiling for volume scoring
    const maxReturns = summary.reduce(
      (acc, row) => Math.max(acc, row.totalReturns),
      1
    );

    const enriched = summary.map((row) => {
      const rejectionRate =
        row.totalReturns > 0 ? row.rejectedCount / row.totalReturns : 0;
      const volumePressure = row.totalReturns / maxReturns; // 0..1
      const customerRisk = (row.averageCustomerRisk || 0) / 100; // 0..1

      // Weighted supplier-side risk score (0-100):
      //   50% rejection rate, 30% avg customer risk, 20% volume pressure
      const supplierRiskScore = Math.round(
        rejectionRate * 50 + customerRisk * 30 + volumePressure * 20
      );

      const supplierRiskLevel =
        supplierRiskScore >= 60
          ? "High"
          : supplierRiskScore >= 30
          ? "Medium"
          : "Low";

      return {
        supplierName: row.supplierName || "Unknown Supplier",
        totalReturns: row.totalReturns,
        approvedCount: row.approvedCount,
        rejectedCount: row.rejectedCount,
        underReviewCount: row.underReviewCount,
        averageCustomerRisk: row.averageCustomerRisk,
        rejectionRate: Number((rejectionRate * 100).toFixed(1)), // %
        supplierRiskScore,
        supplierRiskLevel,
      };
    });

    // Sort by supplier-side risk so the riskiest suppliers bubble to the top
    enriched.sort(
      (a, b) => b.supplierRiskScore - a.supplierRiskScore
    );

    res.json(enriched);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// MODULE 3: Customer Risk Profile Dashboard
const getCustomerRiskProfiles = async (_req, res) => {
  try {
    const now = new Date(); // current date
    const ninetyDaysAgo = new Date(); // recent window start
    ninetyDaysAgo.setDate(now.getDate() - 90); // go 90 days back

    const profiles = await ReturnRequest.aggregate([
      {
        $group: {
          _id: "$customer", // group by customer id
          totalReturns: { $sum: 1 }, // total returns
          averageRiskScore: { $avg: "$risk.score" }, // average risk
          highRiskCount: { $sum: { $cond: [{ $eq: ["$risk.level", "High"] }, 1, 0] } }, // high-risk return count
          recentReturns: {
            $sum: {
              $cond: [{ $gte: ["$createdAt", ninetyDaysAgo] }, 1, 0], // count recent returns
            },
          },
          reasons: { $push: "$reason" }, // collect reasons
        },
      },
      {
        $lookup: {
          from: "users", // join with users collection
          localField: "_id",
          foreignField: "_id",
          as: "customerInfo",
        },
      },
      { $unwind: "$customerInfo" }, // flatten joined customer array
      {
        $project: {
          _id: 0,
          customerId: "$customerInfo._id",
          customerName: "$customerInfo.name",
          customerEmail: "$customerInfo.email",
          totalReturns: 1,
          averageRiskScore: { $round: ["$averageRiskScore", 2] },
          highRiskCount: 1,
          recentReturns: 1,
          reasons: 1,
        },
      },
      { $sort: { averageRiskScore: -1, totalReturns: -1 } }, // sort riskiest first
      { $limit: 10 }, // top 10
    ]);

    const enriched = profiles.map((item) => {
      const counts = {}; // reason frequency store
      item.reasons.forEach((reason) => {
        counts[reason] = (counts[reason] || 0) + 1; // count reason
      });

      const topReason =
        Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || "N/A"; // most frequent reason

      const fraudProbability = Math.min(
        95,
        Math.round((item.averageRiskScore / 100) * 70 + item.highRiskCount * 5 + item.recentReturns * 3)
      ); // simplified explainable probability estimate

      return {
        customerId: item.customerId,
        customerName: item.customerName,
        customerEmail: item.customerEmail,
        totalReturns: item.totalReturns,
        averageRiskScore: item.averageRiskScore,
        highRiskCount: item.highRiskCount,
        recentReturns: item.recentReturns,
        topReason,
        fraudProbability,
      };
    });

    res.json(enriched);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// helper: convert rows into CSV
const toCsv = (rows) => {
  if (!rows.length) return "";

  const headers = Object.keys(rows[0]);

  const escape = (value) => {
    const str = String(value ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headerLine = headers.join(",");
  const lines = rows.map((row) => headers.map((h) => escape(row[h])).join(","));

  return [headerLine, ...lines].join("\n");
};

// MODULE 3: Data Export Engine
const exportReturnsData = async (req, res) => {
  try {
    const format = (req.query.format || "csv").toLowerCase();
    const items = await ReturnRequest.find({})
      .populate("customer", "name email")
      .populate("assignedWarehouse", "name");

    const rows = items.map((item) => ({
      ProductName: item.productName,
      SKU: item.productSku || "",
      ProductType: item.productType,
      SupplierName: item.supplierName || "",
      EstimatedWeightKg: item.estimatedWeightKg || 1,
      Reason: item.reason,
      Status: item.status,
      RiskScore: item.risk?.score || 0,
      RiskLevel: item.risk?.level || "Low",
      CustomerName: item.customer?.name || "",
      CustomerEmail: item.customer?.email || "",
      Warehouse: item.assignedWarehouse?.name || "",
      CreatedAt: item.createdAt?.toISOString?.() || "",
    }));

    if (format === "xlsx") {
      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Returns");

      const buffer = XLSX.write(workbook, {
        type: "buffer",
        bookType: "xlsx",
      });

      res.setHeader(
        "Content-Disposition",
        'attachment; filename="returnguard-returns.xlsx"'
      );
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );

      return res.send(buffer);
    }

    const csv = toCsv(rows);

    res.setHeader(
      "Content-Disposition",
      'attachment; filename="returnguard-returns.csv"'
    );
    res.setHeader("Content-Type", "text/csv");

    return res.send(csv);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// MODULE 3: AI Analytics Summary
// GET returns the cached (or freshly generated) briefing.
// POST /regenerate busts the cache and forces a new generation.
const getAiAnalyticsSummary = async (_req, res) => {
  try {
    const summary = await getAiSummary();
    res.json(summary);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const regenerateAiAnalyticsSummary = async (_req, res) => {
  try {
    clearAiSummaryCache();
    const summary = await getAiSummary({ forceRefresh: true });
    res.json(summary);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Diagnostic: send a SAMPLE approval + rejection email to the logged-in admin.
// Purpose: lets you verify end-to-end delivery without creating a real return.
// Reply contains both results so the admin sees exactly what happened.
const sendTestEmail = async (req, res) => {
  try {
    const targetEmail = (req.body?.to || req.user?.email || "").trim();
    if (!targetEmail) {
      return res.status(400).json({ message: "No recipient email resolved." });
    }

    // build a fake return object with the shape the templates expect
    const fakeReturn = {
      productName: "Sample Product",
      productSku: "TEST-SKU",
      reason: "Damaged",
      decisionNote: "This is a test email from ReturnGuard diagnostics.",
    };

    const approved = await sendReturnApprovedEmail({
      customerEmail: targetEmail,
      customerName: req.user?.name || "Tester",
      returnItem: fakeReturn,
      warehouseName: "Test Warehouse",
    });

    const rejected = await sendReturnRejectedEmail({
      customerEmail: targetEmail,
      customerName: req.user?.name || "Tester",
      returnItem: fakeReturn,
    });

    res.json({
      target: targetEmail,
      approved, // { ok, mode, id } from email.service
      rejected,
      hint:
        approved.mode === "console"
          ? "RESEND_API_KEY is empty — check your server terminal, the payload was printed there."
          : "Check your inbox (and spam folder).",
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getReturnTrendAnalytics,
  getReturnCostImpact,
  getCarbonFootprintEstimate,
  getSupplierPerformance,
  getCustomerRiskProfiles,
  exportReturnsData,
  getAiAnalyticsSummary,
  regenerateAiAnalyticsSummary,
  sendTestEmail,
};