const axios = require("axios"); // import axios for external API requests

// helper: call Google Maps Routes API and return route distance in kilometers
const getDrivingDistanceKm = async (originLat, originLng, destLat, destLng) => {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY; // read Google Maps API key from env
  const url = process.env.GOOGLE_MAPS_ROUTES_URL; // read Routes API URL from env

  if (!apiKey || !url) { // if env is missing
    throw new Error("Google Maps Routes API configuration is missing."); // stop with clear error
  }

  const body = {
    origin: {
      location: {
        latLng: {
          latitude: Number(originLat), // origin latitude
          longitude: Number(originLng), // origin longitude
        },
      },
    },
    destination: {
      location: {
        latLng: {
          latitude: Number(destLat), // destination latitude
          longitude: Number(destLng), // destination longitude
        },
      },
    },
    travelMode: "DRIVE", // use driving route
    routingPreference: "TRAFFIC_AWARE", // consider traffic-aware routing
    computeAlternativeRoutes: false, // only need one best route
    languageCode: "en-US", // response language
    units: "METRIC", // metric system
  };

  const headers = {
    "Content-Type": "application/json", // JSON request body
    "X-Goog-Api-Key": apiKey, // Google API key
    "X-Goog-FieldMask": "routes.distanceMeters,routes.duration", // request only fields we need
  };

  const response = await axios.post(url, body, { headers }); // call Google Routes API

  const route = response?.data?.routes?.[0]; // get first returned route

  if (!route || typeof route.distanceMeters !== "number") { // if route missing
    throw new Error("Google Maps Routes API did not return a valid route."); // throw useful error
  }

  return Number((route.distanceMeters / 1000).toFixed(2)); // convert meters to km
};

module.exports = { getDrivingDistanceKm }; // export service