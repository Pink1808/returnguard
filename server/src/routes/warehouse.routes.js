const express = require("express");
const {
  createWarehouse,
  getWarehouses,
  getWarehouseById,
  updateWarehouse,
  deleteWarehouse,
} = require("../controllers/warehouse.controller");
const { protect } = require("../middleware/auth.middleware");
const allowRoles = require("../middleware/role.middleware");

const router = express.Router();

// Any logged-in user can read the list (customer pickups need it).
router.get("/", protect, getWarehouses);
router.get("/:id", protect, getWarehouseById);

// Admin-only CRUD — matches the Warehouse Management section.
router.post("/", protect, allowRoles("admin"), createWarehouse);
router.put("/:id", protect, allowRoles("admin"), updateWarehouse);
router.delete("/:id", protect, allowRoles("admin"), deleteWarehouse);

module.exports = router;
