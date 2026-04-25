const express = require("express"); // import express
const {
  createReturn,
  previewEvidence,
  getMyReturns,
  getReturnById,
  updateReturn,
  cancelReturn,
  getAllReturns,
  updateAdminEvidenceReview,
  approveReturn,
  rejectReturn,
  getReasonSummary,
  getCustomerHistoryByAdmin,
  getAssignedToWarehouse,
} = require("../controllers/return.controller"); // import controller functions

const { protect } = require("../middleware/auth.middleware"); // auth middleware
const allowRoles = require("../middleware/role.middleware"); // role middleware
const upload = require("../middleware/upload.middleware"); // upload middleware

const router = express.Router(); // create router

router.post("/", protect, allowRoles("customer"), upload.single("evidenceImage"), createReturn); // create return
router.post(
  "/preview-evidence",
  protect,
  allowRoles("customer"),
  upload.single("evidenceImage"),
  previewEvidence
); // customer-side AI pre-check: warns/blocks irrelevant images before submit
router.get("/me", protect, allowRoles("customer"), getMyReturns); // customer history

router.get("/warehouse/assigned", protect, allowRoles("warehouse", "admin"), getAssignedToWarehouse); // warehouse assigned queue

router.get("/admin", protect, allowRoles("admin"), getAllReturns); // admin queue
router.get("/admin/summary/reasons", protect, allowRoles("admin"), getReasonSummary); // reason summary
router.get("/admin/customer/:customerId/history", protect, allowRoles("admin"), getCustomerHistoryByAdmin); // admin customer history
router.patch("/admin/:id/evidence-review", protect, allowRoles("admin"), updateAdminEvidenceReview); // admin semantic evidence review
router.patch("/admin/:id/approve", protect, allowRoles("admin"), approveReturn); // approve return
router.patch("/admin/:id/reject", protect, allowRoles("admin"), rejectReturn); // reject return

router.get("/:id", protect, getReturnById); // get one return
router.put("/:id", protect, allowRoles("customer"), upload.single("evidenceImage"), updateReturn); // update return
router.patch("/:id/cancel", protect, allowRoles("customer"), cancelReturn); // cancel return

module.exports = router; // export router