const ReturnRequest = require("../models/ReturnRequest"); // import return request model
const Warehouse = require("../models/Warehouse"); // import warehouse model
const { analyzeImageQuality } = require("../services/imageQuality.service"); // import technical image quality service
const { analyzeImageSemantics } = require("../services/imageSemantic.service"); // teacher's mod — semantic AI vision check
const { calculateRiskScore } = require("../services/riskScore.service"); // import risk score service
const { findBestWarehouse } = require("../services/routing.service"); // import routing service
const {
  sendReturnApprovedEmail,
  sendReturnRejectedEmail,
  sendHighRiskAlertEmail,
} = require("../services/email.service"); // email templates
const {
  sendHighRiskAlertSms,
  sendReturnApprovedSms,
  sendReturnRejectedSms,
} = require("../services/sms.service"); // SMS alerts (admin risk alert + customer outcome messages)

// threshold tuning for real-time risk alerts
const RISK_ALERT_SCORE_THRESHOLD = 70; // score >= 70 is considered high-risk alert-worthy
const RISK_ALERT_LEVELS = new Set(["High"]); // also alert on High level regardless of score

// decide whether a created/updated return deserves a live alert
const shouldAlertOnRisk = (item) => {
  const score = item?.risk?.score ?? 0;
  const level = item?.risk?.level ?? "Low";
  const poorImage = item?.imageQuality?.exists && (item.imageQuality.score ?? 100) < 40;
  return score >= RISK_ALERT_SCORE_THRESHOLD || RISK_ALERT_LEVELS.has(level) || poorImage;
};

// fire-and-forget: send admin SMS + admin email. Never rejects.
// NOTE: The old real-time Socket.IO "risk:alert" emit has been removed;
// admin notifications now go out by SMS (Twilio) with email as a supplement.
const fireRiskAlert = (populatedItem) => {
  // 1) SMS admin alert (replaces the deprecated real-time UI card)
  try {
    sendHighRiskAlertSms({
      returnItem: populatedItem,
      customer: populatedItem.customer,
    }).catch((err) => console.error("[risk-alert] admin SMS failed:", err.message));
  } catch (error) {
    console.error("[risk-alert] SMS dispatch failed:", error.message);
  }

  // 2) Non-blocking admin email — accept either ALERT_ADMIN_EMAIL (new) or ADMIN_EMAIL (old)
  const adminEmail = process.env.ALERT_ADMIN_EMAIL || process.env.ADMIN_EMAIL;
  if (adminEmail) {
    sendHighRiskAlertEmail({
      adminEmail,
      returnItem: populatedItem,
      customer: populatedItem.customer,
    }).catch((err) => console.error("[risk-alert] admin email failed:", err.message));
  }
};

// helper: system-level technical and initial evidence decision.
//
// TEACHER'S MODIFICATION IS IMPLEMENTED HERE:
//   Technical quality (mime/size/dimensions) is checked FIRST.
//   Then the semantic AI verdict (imageSemantic) is checked so we can
//   auto-filter:
//     (req 2) irrelevant images (scenery/people/unrelated)
//     (req 3) perfectly-fine products (no defect visible for damage claims)
//     (req 4) plus any case where the product is simply not visible
//   Only ambiguous or clearly-valid cases reach the admin.
const evaluateEvidenceDecision = ({ reason, imageQuality, evidenceMeta, imageSemantic }) => {
  // ── 1. Technical checks (old behavior, unchanged) ──────────────────────────
  if (!imageQuality.exists) {
    return {
      technicalStatus: "weak",
      evidenceDecision: "auto_filtered",
      autoFiltered: true,
      autoFilterReason: "No image was uploaded.",
    };
  }

  if (!imageQuality.mimeValid || !imageQuality.sizeValid || imageQuality.score < 40) {
    return {
      technicalStatus: "weak",
      evidenceDecision: "auto_filtered",
      autoFiltered: true,
      autoFilterReason: "Image quality is too weak for review.",
    };
  }

  // ── 2. Semantic AI auto-filter (teacher's modification) ────────────────────
  // Only trust the AI verdict when it actually ran — never punish the user
  // if OpenAI wasn't configured (analyzed === false → skip this block).
  if (imageSemantic?.analyzed) {
    // (req 2) Irrelevant scenery / unrelated content → auto filter.
    if (
      imageSemantic.relevance === "irrelevant" ||
      imageSemantic.imageClass === "irrelevant_scene"
    ) {
      return {
        technicalStatus: "acceptable",
        evidenceDecision: "auto_filtered",
        autoFiltered: true,
        autoFilterReason:
          "Image is not relevant to the stated return (AI vision).",
      };
    }

    // (req 4) Product must be clearly visible — "uncertain" also fails here so
    // scenery / blurry / non-product photos cannot sneak through.
    if (imageSemantic.productVisible !== "yes") {
      return {
        technicalStatus: "acceptable",
        evidenceDecision: "auto_filtered",
        autoFiltered: true,
        autoFilterReason:
          "Uploaded image does not clearly show the product (AI vision).",
      };
    }

    // (req 3) Damage/Defect claim but defect not visibly confirmed → auto filter.
    if (
      ["Damaged", "Defective"].includes(reason) &&
      imageSemantic.defectVisible !== "yes"
    ) {
      return {
        technicalStatus: "acceptable",
        evidenceDecision: "auto_filtered",
        autoFiltered: true,
        autoFilterReason:
          "No damage/defect is visible on the product (AI vision).",
      };
    }
  } else {
    // AI vision did not run at all. Because the teacher-modification makes
    // semantic verification the primary gate, we auto-filter instead of
    // blindly accepting the return. This forces the admin to fix the Grok
    // integration rather than letting unverified returns accumulate.
    return {
      technicalStatus: "acceptable",
      evidenceDecision: "auto_filtered",
      autoFiltered: true,
      autoFilterReason:
        "AI image verification did not run — return blocked pending system check.",
    };
  }

  // ── 3. Reason-vs-evidence-type checks (old behavior, unchanged) ───────────
  if (reason === "Wrong Product" && !["wrong_item", "package_label"].includes(evidenceMeta.evidenceType)) {
    return {
      technicalStatus: "acceptable",
      evidenceDecision: "manual_review",
      autoFiltered: false,
      autoFilterReason: "",
    };
  }

  if (["Damaged", "Defective"].includes(reason) && !["defect_closeup", "full_product"].includes(evidenceMeta.evidenceType)) {
    return {
      technicalStatus: "acceptable",
      evidenceDecision: "manual_review",
      autoFiltered: false,
      autoFilterReason: "",
    };
  }

  if (reason === "Size Issue") {
    return {
      technicalStatus: "acceptable",
      evidenceDecision: "manual_review",
      autoFiltered: false,
      autoFilterReason: "",
    };
  }

  return {
    technicalStatus: "acceptable",
    evidenceDecision: "review_ready",
    autoFiltered: false,
    autoFilterReason: "",
  };
};

// Map internal evidence state into the "pass | review | auto-filter" token
// expected by calculateRiskScore, and derive a claimSupport signal from
// the AI semantic verdict. This fixes the latent bug where riskScore's
// evidenceDecision/claimSupport parameters were never being passed.
const deriveRiskSignals = (evidenceReview, imageSemantic) => {
  let evidenceDecisionToken = "review";
  if (evidenceReview.evidenceDecision === "auto_filtered") evidenceDecisionToken = "auto-filter";
  else if (evidenceReview.evidenceDecision === "review_ready") evidenceDecisionToken = "pass";
  else evidenceDecisionToken = "review";

  let claimSupport = "uncertain";
  if (imageSemantic?.analyzed) {
    if (imageSemantic.imageClass === "product_with_defect") claimSupport = "supported";
    else if (
      imageSemantic.imageClass === "irrelevant_scene" ||
      imageSemantic.productVisible === "no" ||
      imageSemantic.imageClass === "product_no_defect"
    ) {
      claimSupport = "unsupported";
    }
  }

  return { evidenceDecisionToken, claimSupport };
};

// helper: build risk score from customer history, technical evidence quality,
// AND the new AI-derived evidenceDecision/claimSupport signals (teacher's mod).
const buildRiskForCustomer = async ({
  customerId,
  productType,
  reason,
  imageQualityScore,
  evidenceDecision, // "pass" | "review" | "auto-filter"
  claimSupport,     // "supported" | "unsupported" | "uncertain"
}) => {
  const previousReturnCount = await ReturnRequest.countDocuments({
    customer: customerId,
    status: { $ne: "Cancelled" },
  });

  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

  const recentReturnCount = await ReturnRequest.countDocuments({
    customer: customerId,
    status: { $ne: "Cancelled" },
    createdAt: { $gte: ninetyDaysAgo },
  });

  return calculateRiskScore({
    previousReturnCount,
    recentReturnCount,
    productType,
    reason,
    imageQualityScore,
    evidenceDecision,
    claimSupport,
  });
};

// create return request
const createReturn = async (req, res) => {
  try {
    const {
      productName,
      productSku,
      productType,
      supplierName,
      estimatedWeightKg,
      reason,
      description,
      pickupAddress,
      pickupLat,
      pickupLng,
      evidenceType,
    } = req.body;

    const imageQuality = await analyzeImageQuality(req.file); // technical image analysis

    // Teacher's modification — ask OpenAI Vision whether this image is
    // actually relevant, whether the product is visible, and whether a
    // defect is visible. Falls back to "uncertain" if no API key.
    const imageSemantic = await analyzeImageSemantics({
      file: req.file,
      reason,
      productName,
    });

    const evidenceMeta = {
      evidenceType: evidenceType || "other", // customer only tells evidence type
    };

    const evidenceReview = evaluateEvidenceDecision({
      reason,
      imageQuality,
      evidenceMeta,
      imageSemantic, // teacher's mod — semantic input to decision
    });

    const { evidenceDecisionToken, claimSupport } = deriveRiskSignals(
      evidenceReview,
      imageSemantic
    );

    const risk = await buildRiskForCustomer({
      customerId: req.user._id,
      productType,
      reason,
      imageQualityScore: imageQuality.score,
      evidenceDecision: evidenceDecisionToken, // now passed (was dead code)
      claimSupport,                             // now passed (was dead code)
    });

    const imageUrl = req.file
      ? `${req.protocol}://${req.get("host")}/uploads/${req.file.filename}`
      : "";

    // "Under Review" was removed — everything that isn't auto-rejected stays Pending
    // until the admin explicitly approves or rejects it.
    let status = "Pending";
    if (evidenceReview.autoFiltered) {
      status = "Rejected";
    }

    const created = await ReturnRequest.create({
      customer: req.user._id,
      productName,
      productSku,
      productType,
      supplierName: supplierName || "Unknown Supplier",
      estimatedWeightKg: Number(estimatedWeightKg || 1),
      reason,
      description,
      imageUrl,
      imageQuality,
      imageSemantic, // teacher's mod — persist AI vision verdict
      evidenceMeta,
      evidenceReview,
      risk,
      pickupLocation: {
        address: pickupAddress || "",
        lat: Number(pickupLat || 0),
        lng: Number(pickupLng || 0),
      },
      status,
      decisionNote: evidenceReview.autoFiltered ? evidenceReview.autoFilterReason : "",
    
    
    
    
    });

    const populated = await ReturnRequest.findById(created._id)
      .populate("customer", "name email role phone")
      .populate("assignedWarehouse", "name address");

    // real-time risk alert + admin email (non-blocking, safe if no key configured)
    if (shouldAlertOnRisk(populated)) {
      fireRiskAlert(populated);
    }

    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// get logged-in customer's returns
const getMyReturns = async (req, res) => {
  try {
    const items = await ReturnRequest.find({ customer: req.user._id })
      .populate("assignedWarehouse", "name address")
      .sort({ createdAt: -1 });

    res.json(items);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// get one return
const getReturnById = async (req, res) => {
  try {
    const item = await ReturnRequest.findById(req.params.id)
      .populate("customer", "name email role phone")
      .populate("assignedWarehouse", "name address");

    if (!item) {
      return res.status(404).json({ message: "Return request not found." });
    }

    if (
      req.user.role === "customer" &&
      item.customer._id.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({ message: "You can only view your own return." });
    }

    res.json(item);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// update return
const updateReturn = async (req, res) => {
  try {
    const item = await ReturnRequest.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ message: "Return request not found." });
    }

    if (item.customer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Unauthorized update attempt." });
    }

    if (["Approved", "Rejected", "Cancelled"].includes(item.status)) {
      return res.status(400).json({
        message: "This return can no longer be edited.",
      });
    }

    const {
      productName,
      productSku,
      productType,
      supplierName,
      estimatedWeightKg,
      reason,
      description,
      pickupAddress,
      pickupLat,
      pickupLng,
      evidenceType,
    } = req.body;

    if (productName !== undefined) item.productName = productName;
    if (productSku !== undefined) item.productSku = productSku;
    if (productType !== undefined) item.productType = productType;
    if (supplierName !== undefined) item.supplierName = supplierName; // update supplier
    if (estimatedWeightKg !== undefined) item.estimatedWeightKg = Number(estimatedWeightKg); // update weight
    if (reason !== undefined) item.reason = reason;
    if (description !== undefined) item.description = description;
    if (pickupAddress !== undefined) item.pickupLocation.address = pickupAddress;
    if (pickupLat !== undefined) item.pickupLocation.lat = Number(pickupLat);
    if (pickupLng !== undefined) item.pickupLocation.lng = Number(pickupLng);

    item.evidenceMeta.evidenceType = evidenceType || item.evidenceMeta.evidenceType;

    if (req.file) {
      const imageQuality = await analyzeImageQuality(req.file);
      item.imageUrl = `${req.protocol}://${req.get("host")}/uploads/${req.file.filename}`;
      item.imageQuality = imageQuality;

      // teacher's mod — re-run semantic analysis on the new image
      const imageSemantic = await analyzeImageSemantics({
        file: req.file,
        reason: item.reason,
        productName: item.productName,
      });
      item.imageSemantic = imageSemantic;
    }

    item.evidenceReview = evaluateEvidenceDecision({
      reason: item.reason,
      imageQuality: item.imageQuality,
      evidenceMeta: item.evidenceMeta,
      imageSemantic: item.imageSemantic, // teacher's mod
    });

    const riskSignals = deriveRiskSignals(item.evidenceReview, item.imageSemantic);

    item.risk = await buildRiskForCustomer({
      customerId: req.user._id,
      productType: item.productType,
      reason: item.reason,
      imageQualityScore: item.imageQuality?.score || 0,
      evidenceDecision: riskSignals.evidenceDecisionToken,
      claimSupport: riskSignals.claimSupport,
    });

    // reset admin semantic review after customer edits
    item.adminReview = {
      productVisible: "uncertain",
      issueVisibleInImage: "uncertain",
      relevanceStatus: "uncertain",
      claimSupportStatus: "uncertain",
      reviewedByAdmin: false,
      reviewedAt: null,
    };

    // "Under Review" was removed — everything that isn't auto-rejected stays Pending
    // until the admin explicitly approves or rejects it.
    if (item.evidenceReview.autoFiltered) {
      item.status = "Rejected";
      item.decisionNote = item.evidenceReview.autoFilterReason;
    } else {
      item.status = "Pending";
      item.decisionNote = "";
    }

    item.assignedWarehouse = null;
    item.routing = { distanceKm: 0, totalEstimatedCost: 0 };

    await item.save();

    const updated = await ReturnRequest.findById(item._id)
      .populate("customer", "name email role phone")
      .populate("assignedWarehouse", "name address");

    // recheck alert threshold after customer edits (evidence or product type may have changed)
    if (shouldAlertOnRisk(updated)) {
      fireRiskAlert(updated);
    }

    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// cancel return
const cancelReturn = async (req, res) => {
  try {
    const item = await ReturnRequest.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ message: "Return request not found." });
    }

    if (item.customer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Unauthorized cancel attempt." });
    }

    if (["Approved", "Rejected", "Cancelled"].includes(item.status)) {
      return res.status(400).json({
        message: "This return can no longer be cancelled.",
      });
    }

    item.status = "Cancelled";
    await item.save();

    res.json({ message: "Return request cancelled successfully." });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// get admin queue
const getAllReturns = async (req, res) => {
  try {
    const query = {
      "evidenceReview.autoFiltered": { $ne: true },
    };

    if (req.query.status && req.query.status !== "All") {
      query.status = req.query.status;
    }

    if (req.query.risk && req.query.risk !== "All") {
      query["risk.level"] = req.query.risk;
    }

    const items = await ReturnRequest.find(query)
      .populate("customer", "name email role phone")
      .populate("assignedWarehouse", "name address")
      .sort({ createdAt: -1 });

    res.json(items);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// admin semantic evidence review
const updateAdminEvidenceReview = async (req, res) => {
  try {
    const item = await ReturnRequest.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ message: "Return request not found." });
    }

    if (item.status === "Cancelled") {
      return res.status(400).json({ message: "Cancelled returns cannot be reviewed." });
    }

    if (item.evidenceReview?.autoFiltered) {
      return res.status(400).json({ message: "Auto-filtered returns cannot be reviewed manually." });
    }

    const {
      productVisible,
      issueVisibleInImage,
      relevanceStatus,
      claimSupportStatus,
      adminNote,
    } = req.body;

    item.adminReview.productVisible = productVisible || "uncertain";
    item.adminReview.issueVisibleInImage = issueVisibleInImage || "uncertain";
    item.adminReview.relevanceStatus = relevanceStatus || "uncertain";
    item.adminReview.claimSupportStatus = claimSupportStatus || "uncertain";
    item.adminReview.reviewedByAdmin = true;
    item.adminReview.reviewedAt = new Date();

    // "Under Review" was removed — admin review endpoint now only soft-saves
    // the form answers, or hard-rejects when explicitly marked irrelevant/unsupported.
    if (relevanceStatus === "irrelevant" || claimSupportStatus === "unsupported") {
      item.status = "Rejected";
      item.decisionNote = adminNote || "Rejected after admin evidence review.";
    } else {
      item.status = "Pending";
      item.decisionNote = adminNote || "";
    }

    item.assignedWarehouse = null;
    item.routing = { distanceKm: 0, totalEstimatedCost: 0 };

    await item.save();

    const updated = await ReturnRequest.findById(item._id)
      .populate("customer", "name email role phone")
      .populate("assignedWarehouse", "name address");

    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// approve return
const approveReturn = async (req, res) => {
  try {
    const item = await ReturnRequest.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ message: "Return request not found." });
    }

    if (item.status === "Cancelled") {
      return res.status(400).json({
        message: "Cancelled returns cannot be approved.",
      });
    }

    if (item.evidenceReview?.autoFiltered) {
      return res.status(400).json({
        message: "Auto-filtered returns cannot be approved.",
      });
    }

    if (item.status === "Approved") {
      return res.status(400).json({
        message: "This return is already approved.",
      });
    }

    if (item.status === "Rejected") {
      return res.status(400).json({
        message: "Rejected returns cannot be approved.",
      });
    }

    // Treat documents missing `active` (pre-migration) as active.
    const warehouses = await Warehouse.find({ active: { $ne: false } });

    const bestWarehouse =
      item.pickupLocation.lat && item.pickupLocation.lng
        ? await findBestWarehouse(item.pickupLocation.lat, item.pickupLocation.lng, warehouses)
        : null;

    item.status = "Approved";
    item.decisionNote = req.body.decisionNote || "Approved by admin.";

    if (bestWarehouse) {
      item.assignedWarehouse = bestWarehouse.warehouseId;
      item.routing = {
        distanceKm: bestWarehouse.distanceKm,
        totalEstimatedCost: bestWarehouse.totalEstimatedCost,
      };
    }

    await item.save();

    const approved = await ReturnRequest.findById(item._id)
      .populate("customer", "name email role phone")
      .populate("assignedWarehouse", "name address");

    // fire-and-forget notification; approval should never fail because of email
    if (approved.customer?.email) {
      sendReturnApprovedEmail({
        customerEmail: approved.customer.email,
        customerName: approved.customer.name,
        returnItem: approved,
        warehouseName: approved.assignedWarehouse?.name,
      }).catch((err) => console.error("[email] approved notify failed:", err.message));
    }

    // Auto-generated SMS — admin does NOT type anything. Skipped if the
    // customer hasn't added a phone number to their profile yet.
    if (approved.customer?.phone) {
      sendReturnApprovedSms({
        customerPhone: approved.customer.phone,
        customerName: approved.customer.name,
        returnItem: approved,
        warehouseName: approved.assignedWarehouse?.name,
      }).catch((err) => console.error("[sms] approved notify failed:", err.message));
    }

    res.json(approved);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// reject return
const rejectReturn = async (req, res) => {
  try {
    const item = await ReturnRequest.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ message: "Return request not found." });
    }

    if (item.status === "Cancelled") {
      return res.status(400).json({
        message: "Cancelled returns cannot be rejected.",
      });
    }

    if (item.evidenceReview?.autoFiltered) {
      return res.status(400).json({
        message: "Auto-filtered returns cannot be rejected manually.",
      });
    }

    if (item.status === "Rejected") {
      return res.status(400).json({
        message: "This return is already rejected.",
      });
    }

    if (item.status === "Approved") {
      return res.status(400).json({
        message: "Approved returns cannot be rejected directly.",
      });
    }

    item.status = "Rejected";
    item.decisionNote = req.body.decisionNote || "Rejected by admin.";
    item.assignedWarehouse = null;
    item.routing = { distanceKm: 0, totalEstimatedCost: 0 };

    await item.save();

    const rejected = await ReturnRequest.findById(item._id)
      .populate("customer", "name email role phone")
      .populate("assignedWarehouse", "name address");

    // fire-and-forget notification; rejection should never fail because of email
    if (rejected.customer?.email) {
      sendReturnRejectedEmail({
        customerEmail: rejected.customer.email,
        customerName: rejected.customer.name,
        returnItem: rejected,
      }).catch((err) => console.error("[email] rejected notify failed:", err.message));
    }

    // Auto-generated SMS — admin does NOT type anything. Skipped if the
    // customer hasn't added a phone number to their profile yet.
    if (rejected.customer?.phone) {
      sendReturnRejectedSms({
        customerPhone: rejected.customer.phone,
        customerName: rejected.customer.name,
        returnItem: rejected,
      }).catch((err) => console.error("[sms] rejected notify failed:", err.message));
    }

    res.json(rejected);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// reason summary
const getReasonSummary = async (_, res) => {
  try {
    const summary = await ReturnRequest.aggregate([
      {
        $group: {
          _id: "$reason",
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
    ]);

    res.json(summary);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// customer history for admin
const getCustomerHistoryByAdmin = async (req, res) => {
  try {
    const history = await ReturnRequest.find({ customer: req.params.customerId })
      .populate("customer", "name email")
      .populate("assignedWarehouse", "name address")
      .sort({ createdAt: -1 });

    res.json(history);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// warehouse assigned queue
const getAssignedToWarehouse = async (_, res) => {
  try {
    const items = await ReturnRequest.find({
      assignedWarehouse: { $exists: true, $ne: null },
      status: "Approved",
    })
      .populate("customer", "name email")
      .populate("assignedWarehouse", "name address")
      .sort({ createdAt: -1 });

    res.json(items);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Customer-facing PRE-SUBMIT image check.
// Runs the same AI vision verdict as createReturn, but WITHOUT touching the DB.
// The customer uploads the image first, we tell them immediately whether it
// shows the product they're trying to return. If not, the submission is
// blocked on the client so the admin queue never sees irrelevant scenery.
const previewEvidence = async (req, res) => {
  try {
    const { reason, productName } = req.body;
    if (!req.file) {
      return res.status(400).json({ ok: false, message: "No image uploaded." });
    }

    const imageSemantic = await analyzeImageSemantics({
      file: req.file,
      reason,
      productName,
    });

    // Clean up the temp preview file — we are NOT persisting this upload.
    try {
      require("fs").unlinkSync(req.file.path);
    } catch {
      /* best-effort cleanup */
    }

    // Build a customer-friendly verdict.
    // status: "ok" (green) | "warn" (yellow) | "block" (red)
    // ok:true  → customer can submit
    // ok:false → customer must replace the image before submitting
    let status = "warn";
    let ok = true;
    let message = "";

    if (!imageSemantic.analyzed) {
      // STRICT MODE: if the AI vision check did not actually run (network
      // error, missing key, timeout, etc.), we cannot trust the image — so
      // BLOCK submission instead of waving it through. This is the core of
      // the teacher-modification feature: no verification, no return.
      status = "block";
      ok = false;
      message =
        "Our automatic image verification is currently unavailable. Please try again in a moment. (If this keeps happening, the admin must check the server log for the Grok API error.)";
    } else if (
      imageSemantic.relevance === "irrelevant" ||
      imageSemantic.imageClass === "irrelevant_scene"
    ) {
      status = "block";
      ok = false;
      message = `This image does not look like "${productName || "your product"}". Please upload a clear photo of the actual product you are returning.`;
    } else if (imageSemantic.productVisible !== "yes") {
      status = "block";
      ok = false;
      message = `We can't see "${productName || "the product"}" in this image. Please upload a photo that clearly shows the product.`;
    } else if (
      ["Damaged", "Defective"].includes(reason) &&
      imageSemantic.defectVisible !== "yes"
    ) {
      status = "block";
      ok = false;
      message = `You selected "${reason}" but no damage or defect is visible in this image. Please upload a photo that shows the damage.`;
    } else {
      status = "ok";
      ok = true;
      message = "Image looks good — the product is clearly visible.";
    }

    return res.json({
      ok,
      status,
      message,
      verdict: imageSemantic,
    });
  } catch (error) {
    return res.status(500).json({ ok: false, message: error.message });
  }
};

module.exports = {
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
};