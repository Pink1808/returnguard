const Warehouse = require("../models/Warehouse");

// Accept new and legacy field names so forms built against either schema work.
const normalizePayload = (body = {}) => {
  const payload = {
    name: body.name,
    location: body.location ?? body.address,
    category: body.category ?? body.field ?? body.specialization,
    lat: body.lat !== undefined ? Number(body.lat) : undefined,
    lng: body.lng !== undefined ? Number(body.lng) : undefined,
    shippingCost:
      body.shippingCost !== undefined
        ? Number(body.shippingCost)
        : body.handlingCost !== undefined
        ? Number(body.handlingCost)
        : undefined,
  };
  if (body.active !== undefined) payload.active = !!body.active;
  // Strip undefined so partial updates don't overwrite with null.
  Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);
  return payload;
};

const createWarehouse = async (req, res) => {
  try {
    const doc = normalizePayload(req.body);
    if (!doc.name || !doc.location || doc.lat === undefined || doc.lng === undefined) {
      return res.status(400).json({ message: "Name, location, latitude and longitude are required." });
    }
    const warehouse = await Warehouse.create(doc);
    res.status(201).json(warehouse);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// admins see everything (including disabled); customers only see active.
// Treat legacy documents missing the `active` field as active.
const getWarehouses = async (req, res) => {
  try {
    const includeInactive = req.user?.role === "admin";
    const filter = includeInactive ? {} : { active: { $ne: false } };
    const warehouses = await Warehouse.find(filter).sort({ createdAt: -1 });
    res.json(warehouses);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getWarehouseById = async (req, res) => {
  try {
    const warehouse = await Warehouse.findById(req.params.id);
    if (!warehouse) return res.status(404).json({ message: "Warehouse not found." });
    res.json(warehouse);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateWarehouse = async (req, res) => {
  try {
    const doc = normalizePayload(req.body);
    const warehouse = await Warehouse.findByIdAndUpdate(req.params.id, doc, {
      new: true,
      runValidators: true,
    });
    if (!warehouse) return res.status(404).json({ message: "Warehouse not found." });
    res.json(warehouse);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Soft delete: flip `active` off so existing returns that reference this
// warehouse do not break. A `?hard=true` query-string triggers a real delete.
const deleteWarehouse = async (req, res) => {
  try {
    if (req.query.hard === "true") {
      const deleted = await Warehouse.findByIdAndDelete(req.params.id);
      if (!deleted) return res.status(404).json({ message: "Warehouse not found." });
      return res.json({ ok: true, mode: "hard" });
    }
    const warehouse = await Warehouse.findByIdAndUpdate(
      req.params.id,
      { active: false },
      { new: true }
    );
    if (!warehouse) return res.status(404).json({ message: "Warehouse not found." });
    res.json({ ok: true, mode: "soft", warehouse });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createWarehouse,
  getWarehouses,
  getWarehouseById,
  updateWarehouse,
  deleteWarehouse,
};
