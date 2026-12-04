"use client";
import { useEffect, useState } from "react";
import L from "leaflet";
import { Circle, MapContainer, Marker, useMap, useMapEvents } from "react-leaflet";
import { BaseTiles } from "./BaseTiles";
import { MAX_ZOOM, type BaseMapId } from "./mapConfig";

const pinIcon = L.divIcon({
  className: "",
  html: `<div style="transform:translate(-50%,-100%);position:absolute"><svg width="38" height="48" viewBox="0 0 38 48"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#38BDF8"/><stop offset="1" stop-color="#0B5FFF"/></linearGradient></defs><path d="M19 47C19 47 36 29 36 18A17 17 0 1 0 2 18C2 29 19 47 19 47Z" fill="url(#g)" stroke="#fff" stroke-width="2.5"/><circle cx="19" cy="18" r="6.5" fill="#fff"/></svg></div>`,
  iconSize: [0, 0],
});

function Recenter({ lat, lng, zoom }: { lat: number; lng: number; zoom: number }) {
  const map = useMap();
  useEffect(() => { map.setView([lat, lng], Math.max(map.getZoom(), zoom), { animate: true }); }, [lat, lng]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
function Clicks({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}

export interface PickerMapProps { lat: number; lng: number; accuracy?: number | null; height?: number; zoom?: number; onPick: (lat: number, lng: number) => void }

export default function LeafletPickerMap({ lat, lng, accuracy, height = 300, zoom = 17, onPick }: PickerMapProps) {
  const [base, setBase] = useState<BaseMapId>("streets");
  return (
    <div className="relative isolate" style={{ height }}>
      <MapContainer center={[lat, lng]} zoom={zoom} maxZoom={MAX_ZOOM} style={{ height: "100%", width: "100%" }} scrollWheelZoom>
        <BaseTiles base={base} onFallback={setBase} />
        <Recenter lat={lat} lng={lng} zoom={zoom} />
        <Clicks onPick={onPick} />
        {accuracy != null && accuracy > 0 && accuracy < 3000 && <Circle center={[lat, lng]} radius={accuracy} pathOptions={{ color: "#0B5FFF", weight: 1, fillOpacity: 0.08 }} />}
        <Marker position={[lat, lng]} icon={pinIcon} draggable eventHandlers={{ dragend: (e) => { const p = (e.target as L.Marker).getLatLng(); onPick(p.lat, p.lng); } }} />
      </MapContainer>
      <div className="absolute right-3 top-3 z-[1001] flex overflow-hidden rounded-xl border border-navy-900/10 bg-white text-xs font-semibold shadow-lift">
        {(["streets", "satellite"] as const).map((b) => (
          <button key={b} type="button" onClick={() => setBase(b)} className={`px-3 py-2 ${base === b ? "bg-electric text-white" : "text-navy-900 hover:bg-ice"}`}>{b === "streets" ? "Map" : "Satellite"}</button>
        ))}
      </div>
    </div>
  );
}