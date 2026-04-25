// FILE LOCATION: server/src/scripts/seed.js
// Part 1 → Part 2 seed expansion.
// - Warehouses now use the NEW field names: location, category, shippingCost.
// - Seeds a richer dataset so the dashboards have something to show:
//     * 5 customers + 1 admin + 1 warehouse manager
//     * 6 warehouses with varied categories + cities
//     * ~18 returns spread across suppliers, reasons, statuses,
//       risk scores, dates — enough to drive trends/suppliers/cost/
//       carbon/customer-risk graphs meaningfully.

require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");
const Warehouse = require("../models/Warehouse");
const ReturnRequest = require("../models/ReturnRequest");

// ---- helpers ----
const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
};

const pickWarehouse = (warehouses, name) =>
  warehouses.find((w) => w.name === name) || warehouses[0];

const pickUser = (users, email) => users.find((u) => u.email === email);

const seed = async () => {
  try {
    await connectDB();

    // --- Reset so the seed is idempotent ---
    await ReturnRequest.deleteMany({});
    await Warehouse.deleteMany({});
    await User.deleteMany({}); // fresh slate on every seed run

    // --- Users ---
    const admin = new User({
      name: process.env.ADMIN_NAME || "System Admin",
      email: process.env.ADMIN_EMAIL || "admin@returnguard.com",
      password: process.env.ADMIN_PASSWORD || "Admin123",
      role: "admin",
    });

    const warehouseUser = new User({
      name: process.env.WAREHOUSE_NAME || "Warehouse Manager",
      email: process.env.WAREHOUSE_EMAIL || "warehouse@returnguard.com",
      password: process.env.WAREHOUSE_PASSWORD || "Warehouse123",
      role: "warehouse",
    });

    const customers = [
      new User({
        name: "Ahmad Al Jaber",
        email: "ahmad@returnguard.com",
        password: "Customer123",
        role: "customer",
      }),
      new User({
        name: "Pink Akter",
        email: "pink@returnguard.com",
        password: "Customer123",
        role: "customer",
      }),
      new User({
        name: "Nafisa Tahsin",
        email: "nafisa@returnguard.com",
        password: "Customer123",
        role: "customer",
      }),
      new User({
        name: "Tahsin Ahmed",
        email: "tahsin@returnguard.com",
        password: "Customer123",
        role: "customer",
      }),
      new User({
        name: "Rumana Hossain",
        email: "rumana@returnguard.com",
        password: "Customer123",
        role: "customer",
      }),
    ];

    await admin.save();
    await warehouseUser.save();
    for (const c of customers) await c.save();

    // --- Warehouses (6 with categories, new field names) ---
    const warehouses = await Warehouse.insertMany([
      {
        name: "Dhaka Central Warehouse",
        location: "Tejgaon, Dhaka",
        category: "General",
        lat: 23.7639,
        lng: 90.3985,
        shippingCost: 55,
        active: true,
      },
      {
        name: "Uttara Electronics Hub",
        location: "Uttara, Dhaka",
        category: "Electronics",
        lat: 23.8759,
        lng: 90.3795,
        shippingCost: 60,
        active: true,
      },
      {
        name: "Narayanganj Fashion Depot",
        location: "Narayanganj, Dhaka Division",
        category: "Fashion",
        lat: 23.6238,
        lng: 90.5,
        shippingCost: 45,
        active: true,
      },
      {
        name: "Gazipur Cold Storage",
        location: "Gazipur, Dhaka Division",
        category: "Cold Storage",
        lat: 23.9999,
        lng: 90.4203,
        shippingCost: 80,
        active: true,
      },
      {
        name: "Chittagong Port Warehouse",
        location: "Agrabad, Chittagong",
        category: "General",
        lat: 22.3255,
        lng: 91.8135,
        shippingCost: 70,
        active: true,
      },
      {
        name: "Sylhet Beauty Center",
        location: "Zindabazar, Sylhet",
        category: "Beauty",
        lat: 24.8949,
        lng: 91.8687,
        shippingCost: 65,
        active: true,
      },
    ]);

    // --- Returns (varied dataset for meaningful analytics) ---
    const ahmad = pickUser(customers, "ahmad@returnguard.com");
    const pink = pickUser(customers, "pink@returnguard.com");
    const nafisa = pickUser(customers, "nafisa@returnguard.com");
    const tahsin = pickUser(customers, "tahsin@returnguard.com");
    const rumana = pickUser(customers, "rumana@returnguard.com");

    const dhaka = pickWarehouse(warehouses, "Dhaka Central Warehouse");
    const uttara = pickWarehouse(warehouses, "Uttara Electronics Hub");
    const fashion = pickWarehouse(warehouses, "Narayanganj Fashion Depot");
    const beauty = pickWarehouse(warehouses, "Sylhet Beauty Center");
    const cold = pickWarehouse(warehouses, "Gazipur Cold Storage");

    const returns = [
      // --- Samsung (electronics) — mixed results ---
      {
        customer: ahmad._id,
        productName: "Samsung Galaxy S23",
        productSku: "SAM-S23-256",
        productType: "electronics",
        supplierName: "Samsung BD",
        estimatedWeightKg: 0.5,
        reason: "Damaged",
        description: "Screen cracked on arrival.",
        risk: { score: 22, level: "Low", factors: ["First return"] },
        status: "Approved",
        assignedWarehouse: uttara._id,
        routing: { distanceKm: 18.2, totalEstimatedCost: 96.4 },
        pickupLocation: { address: "Banani, Dhaka", lat: 23.795, lng: 90.4048 },
        createdAt: daysAgo(35),
      },
      {
        customer: pink._id,
        productName: "Samsung Galaxy Buds",
        productSku: "SAM-BUDS-2",
        productType: "electronics",
        supplierName: "Samsung BD",
        estimatedWeightKg: 0.2,
        reason: "Defective",
        description: "Right earbud not charging.",
        risk: { score: 30, level: "Low", factors: [] },
        status: "Approved",
        assignedWarehouse: uttara._id,
        routing: { distanceKm: 22.1, totalEstimatedCost: 104.2 },
        pickupLocation: { address: "Dhanmondi, Dhaka", lat: 23.7465, lng: 90.3762 },
        createdAt: daysAgo(28),
      },
      {
        customer: tahsin._id,
        productName: "Samsung 4K Monitor",
        productSku: "SAM-MON-32",
        productType: "electronics",
        supplierName: "Samsung BD",
        estimatedWeightKg: 6,
        reason: "Wrong Product",
        description: "Received 27\" model instead of 32\".",
        risk: { score: 18, level: "Low", factors: [] },
        status: "Approved",
        assignedWarehouse: uttara._id,
        routing: { distanceKm: 14.5, totalEstimatedCost: 89.0 },
        pickupLocation: { address: "Mirpur, Dhaka", lat: 23.8223, lng: 90.3654 },
        createdAt: daysAgo(20),
      },

      // --- Xiaomi — some rejected (forced high supplier risk) ---
      {
        customer: rumana._id,
        productName: "Xiaomi Mi Band 8",
        productSku: "MI-BAND-8",
        productType: "electronics",
        supplierName: "Xiaomi Partners",
        estimatedWeightKg: 0.1,
        reason: "Damaged",
        description: "Strap broke after one day. Image shows unrelated box.",
        risk: { score: 72, level: "High", factors: ["Weak evidence", "Repeat customer"] },
        status: "Rejected",
        decisionNote: "Evidence did not match claim.",
        createdAt: daysAgo(17),
      },
      {
        customer: rumana._id,
        productName: "Xiaomi Redmi Note 12",
        productSku: "MI-NOTE-12",
        productType: "electronics",
        supplierName: "Xiaomi Partners",
        estimatedWeightKg: 0.4,
        reason: "Other",
        description: "Battery drains fast.",
        risk: { score: 68, level: "High", factors: ["Repeat returner"] },
        status: "Rejected",
        decisionNote: "Outside return policy window.",
        createdAt: daysAgo(12),
      },
      {
        customer: nafisa._id,
        productName: "Xiaomi Power Bank 20000",
        productSku: "MI-PB-20K",
        productType: "electronics",
        supplierName: "Xiaomi Partners",
        estimatedWeightKg: 0.7,
        reason: "Defective",
        description: "Does not hold charge.",
        risk: { score: 45, level: "Medium", factors: [] },
        status: "Under Review",
        createdAt: daysAgo(5),
      },

      // --- Zara (fashion) ---
      {
        customer: pink._id,
        productName: "Zara Summer Dress",
        productSku: "ZARA-DRS-44",
        productType: "fashion",
        supplierName: "Zara",
        estimatedWeightKg: 0.5,
        reason: "Size Issue",
        description: "Size M runs small.",
        risk: { score: 15, level: "Low", factors: [] },
        status: "Approved",
        assignedWarehouse: fashion._id,
        routing: { distanceKm: 12.3, totalEstimatedCost: 69.6 },
        pickupLocation: { address: "Dhanmondi, Dhaka", lat: 23.7465, lng: 90.3762 },
        createdAt: daysAgo(40),
      },
      {
        customer: nafisa._id,
        productName: "Zara Blazer",
        productSku: "ZARA-BLZ-38",
        productType: "fashion",
        supplierName: "Zara",
        estimatedWeightKg: 0.8,
        reason: "Size Issue",
        description: "Shoulders too wide.",
        risk: { score: 20, level: "Low", factors: [] },
        status: "Approved",
        assignedWarehouse: fashion._id,
        routing: { distanceKm: 9.2, totalEstimatedCost: 63.4 },
        pickupLocation: { address: "Gulshan, Dhaka", lat: 23.7925, lng: 90.4078 },
        createdAt: daysAgo(22),
      },
      {
        customer: ahmad._id,
        productName: "Zara Sneakers",
        productSku: "ZARA-SNK-42",
        productType: "fashion",
        supplierName: "Zara",
        estimatedWeightKg: 1.0,
        reason: "Wrong Product",
        description: "Wrong colour shipped.",
        risk: { score: 35, level: "Medium", factors: [] },
        status: "Under Review",
        createdAt: daysAgo(3),
      },

      // --- H&M (fashion) — one fraud attempt ---
      {
        customer: tahsin._id,
        productName: "H&M Hoodie",
        productSku: "HM-HDY-L",
        productType: "fashion",
        supplierName: "H&M",
        estimatedWeightKg: 0.6,
        reason: "Damaged",
        description: "Hole on sleeve.",
        risk: { score: 28, level: "Low", factors: [] },
        status: "Approved",
        assignedWarehouse: fashion._id,
        routing: { distanceKm: 11.8, totalEstimatedCost: 68.6 },
        pickupLocation: { address: "Banani, Dhaka", lat: 23.795, lng: 90.4048 },
        createdAt: daysAgo(18),
      },
      {
        customer: rumana._id,
        productName: "H&M Jacket",
        productSku: "HM-JKT-M",
        productType: "fashion",
        supplierName: "H&M",
        estimatedWeightKg: 1.1,
        reason: "Damaged",
        description: "Minor stain, photo blurry.",
        risk: { score: 78, level: "High", factors: ["Blurry image", "High returner"] },
        status: "Rejected",
        decisionNote: "Stain not visible; looks like normal wear.",
        createdAt: daysAgo(14),
      },

      // --- L'Oreal (beauty) ---
      {
        customer: pink._id,
        productName: "L'Oreal Serum",
        productSku: "LOR-SRM-30",
        productType: "beauty",
        supplierName: "L'Oreal",
        estimatedWeightKg: 0.2,
        reason: "Defective",
        description: "Pump does not work.",
        risk: { score: 32, level: "Medium", factors: [] },
        status: "Approved",
        assignedWarehouse: beauty._id,
        routing: { distanceKm: 203.4, totalEstimatedCost: 471.8 },
        pickupLocation: { address: "Dhanmondi, Dhaka", lat: 23.7465, lng: 90.3762 },
        createdAt: daysAgo(10),
      },
      {
        customer: nafisa._id,
        productName: "L'Oreal Shampoo Pack",
        productSku: "LOR-SHA-2PK",
        productType: "beauty",
        supplierName: "L'Oreal",
        estimatedWeightKg: 1.0,
        reason: "Wrong Product",
        description: "Received conditioner, not shampoo.",
        risk: { score: 25, level: "Low", factors: [] },
        status: "Approved",
        assignedWarehouse: beauty._id,
        routing: { distanceKm: 205.0, totalEstimatedCost: 475.0 },
        pickupLocation: { address: "Gulshan, Dhaka", lat: 23.7925, lng: 90.4078 },
        createdAt: daysAgo(8),
      },

      // --- IKEA (home) ---
      {
        customer: ahmad._id,
        productName: "IKEA Desk Lamp",
        productSku: "IKE-LMP-01",
        productType: "home",
        supplierName: "IKEA",
        estimatedWeightKg: 2.0,
        reason: "Damaged",
        description: "Base cracked during shipping.",
        risk: { score: 24, level: "Low", factors: [] },
        status: "Approved",
        assignedWarehouse: dhaka._id,
        routing: { distanceKm: 5.2, totalEstimatedCost: 65.4 },
        pickupLocation: { address: "Banani, Dhaka", lat: 23.795, lng: 90.4048 },
        createdAt: daysAgo(6),
      },
      {
        customer: tahsin._id,
        productName: "IKEA Bookshelf",
        productSku: "IKE-SHF-05",
        productType: "home",
        supplierName: "IKEA",
        estimatedWeightKg: 12.0,
        reason: "Wrong Product",
        description: "Missing a shelf board.",
        risk: { score: 30, level: "Low", factors: [] },
        status: "Under Review",
        createdAt: daysAgo(2),
      },

      // --- Fresh food (cold storage) ---
      {
        customer: nafisa._id,
        productName: "Organic Frozen Berries",
        productSku: "FOOD-BER-500",
        productType: "other",
        supplierName: "FreshFarm",
        estimatedWeightKg: 0.5,
        reason: "Damaged",
        description: "Arrived thawed.",
        risk: { score: 20, level: "Low", factors: [] },
        status: "Approved",
        assignedWarehouse: cold._id,
        routing: { distanceKm: 24.0, totalEstimatedCost: 128.0 },
        pickupLocation: { address: "Gulshan, Dhaka", lat: 23.7925, lng: 90.4078 },
        createdAt: daysAgo(1),
      },
      {
        customer: pink._id,
        productName: "Organic Yogurt Pack",
        productSku: "FOOD-YOG-6",
        productType: "other",
        supplierName: "FreshFarm",
        estimatedWeightKg: 1.2,
        reason: "Damaged",
        description: "Broken seal.",
        risk: { score: 26, level: "Low", factors: [] },
        status: "Pending",
        createdAt: daysAgo(0),
      },

      // --- Pending un-routed fresh return ---
      {
        customer: rumana._id,
        productName: "Generic Kitchen Knife",
        productSku: "GEN-KNF-01",
        productType: "other",
        supplierName: "Unknown Supplier",
        estimatedWeightKg: 0.4,
        reason: "Other",
        description: "Not sharp enough.",
        risk: { score: 55, level: "Medium", factors: ["Vague reason"] },
        status: "Pending",
        createdAt: daysAgo(0),
      },
    ];

    await ReturnRequest.insertMany(returns);

    console.log("Seed completed.");
    console.log(`- ${customers.length} customers, 1 admin, 1 warehouse manager`);
    console.log(`- ${warehouses.length} warehouses`);
    console.log(`- ${returns.length} return requests`);
    console.log(`Admin login: ${admin.email} / ${process.env.ADMIN_PASSWORD}`);
    console.log(`Warehouse login: ${warehouseUser.email} / ${process.env.WAREHOUSE_PASSWORD}`);
    console.log("Customer logins: ahmad|pink|nafisa|tahsin|rumana @returnguard.com / Customer123");

    await mongoose.connection.close();
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
};

seed();
