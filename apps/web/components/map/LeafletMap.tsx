"use client";
import { useEffect } from "react";
import L from "leaflet";
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { directionsUrl, km } from "@/lib/utils";
import type { MapProps } from "./PharmacyMap";

const pin = (verified: boolean) => L.divIcon({
  className: "",
  html: `<div style="width:34px;height:34px;border-radius:12px;background:${verified ? "linear-gradient(135deg,#22D3EE,#1E6BFF)" : "#94A3B8"};display:grid;place-items:center;box-shadow:0 6px 16px rgba(30,107,255,.45);border:2px solid #fff"><svg width="16" height="16" viewBox="0 0 24 24" fill="#fff"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg></div>`,
  iconSize: [34, 34], iconAnchor: [17, 17],
});

function Fit({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => { if (points.length) map.fitBounds(L.latLngBounds(points).pad(0.2), { maxZoom: 15 }); }, [map, JSON.stringify(points)]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function LeafletMap({ pharmacies, center, user, height = 420, onSelect }: MapProps) {
  const c = center || user || (pharmacies[0] ? { lat: pharmacies[0].latitude, lng: pharmacies[0].longitude } : { lat: 30.3753, lng: 69.3451 });
  const pts: [number, number][] = pharmacies.map((p) => [p.latitude, p.longitude]);
  if (user) pts.push([user.lat, user.lng]);
  return (
    <MapContainer center={[c.lat, c.lng]} zoom={pharmacies.length ? 12 : 5} style={{ height, width: "100%" }} scrollWheelZoom={false}>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Fit points={pts} />
      {user && <CircleMarker center={[user.lat, user.lng]} radius={9} pathOptions={{ color: "#fff", weight: 3, fillColor: "#1E6BFF", fillOpacity: 1 }}><Popup>You are here</Popup></CircleMarker>}
      {pharmacies.map((p) => (
        <Marker key={p.id} position={[p.latitude, p.longitude]} icon={pin(p.status === "approved")} eventHandlers={{ click: () => onSelect?.(p) }}>
          <Popup>
            <strong>{p.name}</strong><br />{p.address_line}, {p.city}<br />
            {p.distance_km != null && <>{km(p.distance_km)} away<br /></>}
            {p.is_24_hours ? "Open 24 hours" : p.opening_hours}<br />
            <a href={`/customer/pharmacies/${p.id}`}>View pharmacy</a> · <a href={directionsUrl(p.latitude, p.longitude)} target="_blank" rel="noopener noreferrer">Directions</a>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
