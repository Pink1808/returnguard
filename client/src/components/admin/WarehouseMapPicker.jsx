// FILE LOCATION: client/src/components/admin/WarehouseMapPicker.jsx
// OpenStreetMap-backed coordinate picker using react-leaflet.
//
// WHY: admins shouldn't have to hand-type latitude/longitude. They click on
// the map and the marker updates; the parent gets the new (lat, lng) through
// onChange. The map is powered entirely by OpenStreetMap tiles — no API key
// required and no Google dependency.

import { useEffect, useMemo } from "react";
import {
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";

// Default Leaflet marker icons look for files that Vite doesn't know about,
// so we rebind them to the public CDN copies. This is the standard fix when
// Leaflet is bundled by Vite/webpack and the marker would otherwise disappear.
const markerIcon = new L.Icon({
  iconUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
  iconRetinaUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
  shadowUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

// Internal: translate click events on the map into (lat, lng) values.
const ClickCapture = ({ onPick }) => {
  useMapEvents({
    click: (e) => onPick(e.latlng.lat, e.latlng.lng),
  });
  return null;
};

// Internal: keep the map view centered on the current lat/lng prop so the
// pin visibly follows programmatic edits (e.g. typing into the lat/lng input).
const RecenterOnChange = ({ lat, lng }) => {
  const map = useMap();
  useEffect(() => {
    if (
      typeof lat === "number" &&
      typeof lng === "number" &&
      !Number.isNaN(lat) &&
      !Number.isNaN(lng)
    ) {
      map.setView([lat, lng], map.getZoom(), { animate: true });
    }
  }, [lat, lng, map]);
  return null;
};

const WarehouseMapPicker = ({ lat, lng, onChange }) => {
  // Default to central Dhaka if lat/lng are missing/invalid.
  const center = useMemo(() => {
    const safeLat =
      typeof lat === "number" && !Number.isNaN(lat) ? lat : 23.7639;
    const safeLng =
      typeof lng === "number" && !Number.isNaN(lng) ? lng : 90.3985;
    return [safeLat, safeLng];
  }, [lat, lng]);

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-800">
      <MapContainer
        center={center}
        zoom={12}
        scrollWheelZoom
        style={{ height: 320, width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker position={center} icon={markerIcon} />
        <ClickCapture onPick={(la, ln) => onChange(la, ln)} />
        <RecenterOnChange lat={center[0]} lng={center[1]} />
      </MapContainer>
      <p className="px-4 py-2 text-xs text-zinc-500">
        Click anywhere on the map to place the warehouse pin.
      </p>
    </div>
  );
};

export default WarehouseMapPicker;
