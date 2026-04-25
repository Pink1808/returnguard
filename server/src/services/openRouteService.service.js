// services/openRouteService.service.js
// Free routing adapter using OpenRouteService (https://openrouteservice.org).
// Free tier: 2,000 requests/day, 40 RPM, no credit card.
//
// Returns driving distance in kilometres between two lat/lng points.
// Throws on any missing config or bad response so the caller (routing.service.js)
// can cleanly fall back to the next provider.

const axios = require("axios"); // HTTP client (already a project dependency)

// ORS expects coordinates in [longitude, latitude] order — the opposite of
// most map APIs. We keep the (lat, lng) arg order in our signature for
// consistency with googleMaps.service.js and just swap when we build the body.
const getDrivingDistanceKm = async (originLat, originLng, destLat, destLng) => {
  const apiKey = (process.env.OPENROUTESERVICE_API_KEY || "").trim();
  const baseUrl = (
    process.env.OPENROUTESERVICE_URL ||
    "https://api.openrouteservice.org/v2/directions/driving-car"
  ).trim();

  if (!apiKey) {
    // caller expects a throw — this lets routing.service.js try the next provider
    throw new Error("OpenRouteService API key missing.");
  }

  // POST body form (works for all plans — GET has length limits with multi-point)
  const body = {
    coordinates: [
      [Number(originLng), Number(originLat)], // start [lng, lat]
      [Number(destLng), Number(destLat)], // end   [lng, lat]
    ],
    units: "km", // response distance is already in km
  };

  const headers = {
    Authorization: apiKey, // ORS keys go in a raw Authorization header (no "Bearer")
    "Content-Type": "application/json",
    Accept: "application/json, application/geo+json",
  };

  // 5s timeout — never block a user response waiting on a map provider
  const response = await axios.post(baseUrl, body, { headers, timeout: 5000 });

  // ORS returns two possible shapes depending on the endpoint variant:
  //   (A) routes[0].summary.distance  — directions/driving-car (plain JSON)
  //   (B) features[0].properties.summary.distance  — if GeoJSON variant
  const route = response?.data?.routes?.[0];
  const feature = response?.data?.features?.[0];

  const distanceKm =
    route?.summary?.distance ??
    feature?.properties?.summary?.distance ??
    null;

  if (typeof distanceKm !== "number") {
    throw new Error("OpenRouteService did not return a valid distance.");
  }

  // Because we set units:"km" above, distance is already in km.
  return Number(distanceKm.toFixed(2));
};

module.exports = { getDrivingDistanceKm };
