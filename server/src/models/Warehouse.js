const mongoose = require("mongoose");

// Warehouse schema
// - location replaces the older `address` field.
// - category captures specialisation ("Electronics", "Fashion", "Cold Storage"...).
// - shippingCost replaces the older `handlingCost` field and is what routing uses.
// Backwards-compat aliases are read in the controller so legacy docs still load.

const warehouseSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      trim: true,
      default: "General",
    },
    lat: {
      type: Number,
      required: true,
    },
    lng: {
      type: Number,
      required: true,
    },
    shippingCost: {
      type: Number,
      default: 50,
      min: 0,
    },
    active: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Warehouse", warehouseSchema);
