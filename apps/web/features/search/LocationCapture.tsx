"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { Crosshair, Loader2, MapPin, Search } from "lucide-react";
import { Skeleton } from "@/components/ui/feedback";
import { CITY_PRESETS, GPS_MESSAGES, getPreciseLocation, reverseGeocode, type GpsStatus } from "@/hooks/useLocation";
import type { PickerMapProps } from "@/components/map/LeafletPickerMap";

const PickerMap = dynamic<PickerMapProps>(() => import("@/components/map/LeafletPickerMap"), { ssr: false, loading: () => <Skeleton className="h-[300px] w-full" /> });

export interface CapturedLocation { lat: number; lng: number; accuracy?: number | null; address?: string | null; city?: string | null; province?: string | null }

/**
 * Exact-location capture: high-accuracy GPS, address search, and a draggable pin to fine-tune.
 * Calls `onChange` with 6-decimal coordinates (~10 cm) plus the reverse-geocoded address when available.
 */
export function LocationCapture({ value, onChange, cityHint, height = 300 }: { value: CapturedLocation | null; onChange: (l: CapturedLocation) => void; cityHint?: string | null; height?: number }) {
  const [status, setStatus] = useState<GpsStatus>("idle");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [lookupMsg, setLookupMsg] = useState("");
  const preset = CITY_PRESETS.find((c) => c.label === cityHint);
  const center = value ?? (preset ? { lat: preset.lat, lng: preset.lng } : { lat: 30.3753, lng: 69.3451 });

  const set = async (lat: number, lng: number, accuracy?: number | null) => {
    const base = { lat: +lat.toFixed(6), lng: +lng.toFixed(6), accuracy: accuracy ?? null };
    onChange(base);
    const geo = await reverseGeocode(base.lat, base.lng);
    if (geo) onChange({ ...base, ...geo });
  };

  const gps = async () => {
    const fix = await getPreciseLocation(setStatus, (p) => onChange({ lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6), accuracy: p.accuracy }));
    if (fix) await set(fix.lat, fix.lng, fix.accuracy);
  };

  const search = async () => {
    if (query.trim().length < 3) return;
    setSearching(true); setLookupMsg("");
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=pk&q=${encodeURIComponent(query + (cityHint ? `, ${cityHint}` : ""))}`);
      const j = await r.json();
      if (j[0]) await set(parseFloat(j[0].lat), parseFloat(j[0].lon)); else setLookupMsg("Address not found — try a nearby landmark, or tap the map.");
    } catch { setLookupMsg("Address search is unavailable — tap the map to place the pin."); } finally { setSearching(false); }
  };

  const busy = status === "locating" || status === "refining";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={gps} disabled={busy} className="btn-primary h-10 px-4 text-sm">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}{busy ? GPS_MESSAGES[status] : "Use my exact location"}
        </button>
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 focus-within:ring-2 focus-within:ring-electric/30">
          <Search className="h-4 w-4 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }}
            placeholder="Search address or landmark" className="h-10 flex-1 bg-transparent text-sm outline-none" aria-label="Search address" />
          {searching && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
        </div>
      </div>
      {(status !== "idle" && !busy) && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{GPS_MESSAGES[status]}</p>}
      {lookupMsg && <p className="text-sm text-amber-700">{lookupMsg}</p>}
      <div className="overflow-hidden rounded-2xl border border-slate-200">
        <PickerMap lat={center.lat} lng={center.lng} accuracy={value?.accuracy} height={height} zoom={value ? 17 : preset ? 12 : 5} onPick={(la, ln) => set(la, ln)} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-electric" />{value ? `${value.lat.toFixed(6)}, ${value.lng.toFixed(6)}` : "No location set"}</span>
        {value?.accuracy != null && <span className={value.accuracy <= 50 ? "text-emerald-600" : "text-amber-600"}>GPS accuracy ±{value.accuracy} m{value.accuracy > 50 ? " — drag the pin to the exact spot" : ""}</span>}
        <span>Tip: tap the map or drag the pin to fine-tune.</span>
      </div>
    </div>
  );
}
