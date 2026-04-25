// services/routing.service.js
// Picks the cheapest warehouse to route a return pickup to. Tries multiple
// distance providers in priority order so the app keeps working no matter
// which API keys are (or aren't) configured:
//
//   1) OpenRouteService (free tier — recommended)
//   2) Google Maps Routes API
//   3) Haversine great-circle formula (no API, no network — always works)

const { getDrivingDistanceKm: orsDistanceKm } = require("./openRouteService.service");
const { getDrivingDistanceKm: gmapsDistanceKm } = require("./googleMaps.service");

// --- Haversine (offline fallback) ---
const toRadians = (deg) => (deg * Math.PI) / 180;

const haversineDistanceKm = (lat1, lon1, lat2, lon2) => {
  const earthRadiusKm = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// Get the best distance we can, given the providers we have configured.
// Returns { distanceKm, source }. Never throws.
const resolveDistanceKm = async (fromLat, fromLng, toLat, toLng) => {
  // 1) OpenRouteService (free API — the default recommended path)
  if ((process.env.OPENROUTESERVICE_API_KEY || "").trim()) {
    try {
      const km = await orsDistanceKm(fromLat, fromLng, toLat, toLng);
      return { distanceKm: km, source: "openrouteservice" };
    } catch (error) {
      console.warn(
        `[routing] ORS failed (${error.message}); falling back to next provider.`
      );
    }
  }

  // 2) Google Maps Routes API (paid but billable — only used if key is set)
  if ((process.env.GOOGLE_MAPS_API_KEY || "").trim()) {
    try {
      const km = await gmapsDistanceKm(fromLat, fromLng, toLat, toLng);
      return { distanceKm: km, source: "googlemaps" };
    } catch (error) {
      console.warn(
        `[routing] Google Maps failed (${error.message}); using haversine.`
      );
    }
  }

  // 3) Haversine — pure math, always available
  const km = haversineDistanceKm(fromLat, fromLng, toLat, toLng);
  return { distanceKm: km, source: "haversine" };
};

// Choose the cheapest warehouse for a given pickup location.
const findBestWarehouse = async (pickupLat, pickupLng, warehouses) => {
  if (!warehouses.length) return null;

  let bestOption = null;

  for (const warehouse of warehouses) {
    const { distanceKm, source } = await resolveDistanceKm(
      pickupLat,
      pickupLng,
      warehouse.lat,
      warehouse.lng
    );

    const transportCost = distanceKm * 2; // simple distance-based transport cost
    // Accept the new shippingCost field and fall back to the legacy
    // handlingCost so pre-migration documents continue to route correctly.
    const perReturnCost =
      typeof warehouse.shippingCost === "number"
        ? warehouse.shippingCost
        : typeof warehouse.handlingCost === "number"
        ? warehouse.handlingCost
        : 50;
    const totalEstimatedCost = transportCost + perReturnCost;

    if (!bestOption || totalEstimatedCost < bestOption.totalEstimatedCost) {
      bestOption = {
        warehouseId: warehouse._id,
        warehouseName: warehouse.name,
        distanceKm: Number(distanceKm.toFixed(2)),
        totalEstimatedCost: Number(totalEstimatedCost.toFixed(2)),
        distanceSource: source, // useful for debug / admin UI badge
      };
    }
  }

  return bestOption;
};

module.exports = { findBestWarehouse, resolveDistanceKm };
