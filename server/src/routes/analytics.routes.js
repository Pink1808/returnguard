const express = require("express"); // import express
const {
  getReturnTrendAnalytics,
  getReturnCostImpact,
  getCarbonFootprintEstimate,
  getSupplierPerformance,
  getCustomerRiskProfiles,
  exportReturnsData,
  getAiAnalyticsSummary,
  regenerateAiAnalyticsSummary,
  sendTestEmail,
} = require("../controllers/analytics.controller"); // import analytics controllers

const { protect } = require("../middleware/auth.middleware"); // auth middleware
const allowRoles = require("../middleware/role.middleware"); // role middleware

const router = express.Router(); // create router

router.get(
  "/returns/trends",
  protect,
  allowRoles("admin"),
  getReturnTrendAnalytics
); // return trend analytics

router.get(
  "/returns/cost-impact",
  protect,
  allowRoles("admin"),
  getReturnCostImpact
); // return cost calculator

router.get(
  "/returns/carbon-footprint",
  protect,
  allowRoles("admin"),
  getCarbonFootprintEstimate
); // carbon footprint estimator

router.get(
  "/suppliers/performance",
  protect,
  allowRoles("admin"),
  getSupplierPerformance
); // supplier performance tracker

router.get(
  "/customers/risk-profiles",
  protect,
  allowRoles("admin"),
  getCustomerRiskProfiles
); // customer risk profile dashboard

router.get(
  "/returns/export",
  protect,
  allowRoles("admin"),
  exportReturnsData
); // data export engine

// AI-generated analytics summary (cached 15 min)
router.get(
  "/ai-summary",
  protect,
  allowRoles("admin"),
  getAiAnalyticsSummary
);

router.post(
  "/ai-summary/regenerate",
  protect,
  allowRoles("admin"),
  regenerateAiAnalyticsSummary
);

// Diagnostic — logged-in admin fires a real test email through the pipeline.
router.post(
  "/email/test",
  protect,
  allowRoles("admin"),
  sendTestEmail
);

module.exports = router; // export router