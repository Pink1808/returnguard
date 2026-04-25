const mongoose = require("mongoose"); // import mongoose for schema building

const returnRequestSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId, // linked customer id
      ref: "User", // points to User model
      required: true, // every return must have a customer
    },

    productName: {
      type: String, // product name
      required: true, // required field
      trim: true, // remove extra spaces
    },

    productSku: {
      type: String, // product SKU
      trim: true, // remove extra spaces
      default: "", // default empty
    },

    productType: {
      type: String, // product type
      enum: ["electronics", "fashion", "beauty", "home", "other"], // allowed values
      default: "other", // default
    },
    supplierName: {
      type: String, // optional supplier or vendor name
      trim: true, // remove extra spaces
      default: "Unknown Supplier", // default if not provided
    },

    estimatedWeightKg: {
      type: Number, // estimated product weight in kilograms
      default: 1, // default weight if unknown
    },

    reason: {
      type: String, // return reason
      enum: ["Damaged", "Size Issue", "Wrong Product", "Defective", "Other"], // allowed values
      required: true, // required
    },

    description: {
      type: String, // issue description
      trim: true, // remove extra spaces
      default: "", // default empty
    },

    imageUrl: {
      type: String, // uploaded image URL
      default: "", // default empty
    },

    imageQuality: {
      exists: { type: Boolean, default: false }, // whether image exists
      mimeValid: { type: Boolean, default: false }, // whether type is valid
      sizeValid: { type: Boolean, default: false }, // whether size is valid
      width: { type: Number, default: 0 }, // width
      height: { type: Number, default: 0 }, // height
      score: { type: Number, default: 0 }, // technical image score
      notes: { type: String, default: "" }, // technical notes
    },

    // Teacher's modification — semantic judgement from AI vision.
    // Technical quality alone is NOT enough, so we store a separate
    // semantic verdict that auto-filters irrelevant/fine-product cases
    // before they reach the admin.
    imageSemantic: {
      analyzed: { type: Boolean, default: false }, // whether AI vision ran
      productVisible: {
        type: String, // whether the stated product is visible
        enum: ["yes", "no", "uncertain"],
        default: "uncertain",
      },
      defectVisible: {
        type: String, // whether damage/defect is visible
        enum: ["yes", "no", "uncertain"],
        default: "uncertain",
      },
      relevance: {
        type: String, // whether image is relevant to the return at all
        enum: ["relevant", "irrelevant", "uncertain"],
        default: "uncertain",
      },
      imageClass: {
        type: String, // overall semantic class
        enum: [
          "product_with_defect",
          "product_no_defect",
          "irrelevant_scene",
          "unreadable",
        ],
        default: "unreadable",
      },
      reasoning: { type: String, default: "" }, // short AI reasoning text
      source: {
        type: String, // where the verdict came from
        enum: ["openai", "gemini", "grok", "fallback"],
        default: "fallback",
      },
    },

    evidenceMeta: {
      evidenceType: {
        type: String, // what kind of proof customer uploaded
        enum: ["full_product", "defect_closeup", "wrong_item", "package_label", "other"], // allowed types
        default: "other", // default
      },
    },

    evidenceReview: {
      technicalStatus: {
        type: String, // technical evidence quality result
        enum: ["weak", "acceptable"], // allowed values
        default: "weak", // default
      },
      evidenceDecision: {
        type: String, // system-level evidence routing decision
        enum: ["auto_filtered", "manual_review", "review_ready"], // allowed values
        default: "manual_review", // default
      },
      autoFiltered: {
        type: Boolean, // whether system auto-filtered it
        default: false, // default false
      },
      autoFilterReason: {
        type: String, // why it was auto-filtered
        default: "", // default empty
      },
    },

    adminReview: {
      productVisible: {
        type: String, // admin checks whether product is visible
        enum: ["yes", "no", "uncertain"], // allowed values
        default: "uncertain", // default
      },
      issueVisibleInImage: {
        type: String, // admin checks whether issue is visible
        enum: ["yes", "no", "partly", "uncertain"], // allowed values
        default: "uncertain", // default
      },
      relevanceStatus: {
        type: String, // admin checks whether image is relevant
        enum: ["relevant", "irrelevant", "uncertain"], // allowed values
        default: "uncertain", // default
      },
      claimSupportStatus: {
        type: String, // admin checks whether image supports the claim
        enum: ["supported", "unsupported", "uncertain"], // allowed values
        default: "uncertain", // default
      },
      reviewedByAdmin: {
        type: Boolean, // whether admin reviewed evidence semantically
        default: false, // default false
      },
      reviewedAt: {
        type: Date, // when admin reviewed it
        default: null, // default null
      },
    },

    risk: {
      score: { type: Number, default: 0 }, // numeric risk score
      level: {
        type: String, // text risk level
        enum: ["Low", "Medium", "High"], // allowed values
        default: "Low", // default
      },
      factors: [{ type: String }], // risk explanations
    },

    pickupLocation: {
      address: { type: String, default: "" }, // pickup address
      lat: { type: Number, default: 0 }, // latitude
      lng: { type: Number, default: 0 }, // longitude
    },

    status: {
      type: String, // workflow status
      // "Under Review" was removed — AI vision is the gate, admins only approve or reject
      enum: ["Pending", "Approved", "Rejected", "Cancelled"], // allowed values
      default: "Pending", // default
    },

    decisionNote: {
      type: String, // admin decision note
      default: "", // default empty
    },

    assignedWarehouse: {
      type: mongoose.Schema.Types.ObjectId, // linked warehouse id
      ref: "Warehouse", // points to Warehouse model
      default: null, // default null
    },

    routing: {
      distanceKm: { type: Number, default: 0 }, // route distance
      totalEstimatedCost: { type: Number, default: 0 }, // route cost
    },
  },
  { timestamps: true } // automatically add createdAt and updatedAt
);

module.exports = mongoose.model("ReturnRequest", returnRequestSchema); // export model