"use client";
import { Crosshair, Loader2, MapPin, X } from "lucide-react";
import { CITY_PRESETS, type GpsStatus, type Loc } from "@/hooks/useLocation";

export function LocationPicker({ loc, status, message, requestGps, setManual }: { loc: Loc | null; status: GpsStatus; message: string; requestGps: () => void; setManual: (l: Loc | null) => void }) {
  const busy = status === "locating" || status === "refining";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" onClick={requestGps} disabled={busy}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-medium text-slate-700 shadow-sm transition hover:border-electric/40 hover:text-electric disabled:opacity-70">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}{busy ? message : "Use my location"}
        </button>
        <label className="sr-only" htmlFor="city-select">Choose area manually</label>
        <select id="city-select" value={loc?.source === "manual" ? loc.label : ""} onChange={(e) => setManual(CITY_PRESETS.find((c) => c.label === e.target.value) || null)}
          className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-slate-700 shadow-sm">
          <option value="">Choose city…</option>
          {CITY_PRESETS.map((c) => <option key={c.label}>{c.label}</option>)}
        </select>
        {loc && (
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-electric/10 px-3 py-1.5 text-electric">
            <MapPin className="h-4 w-4 shrink-0" /><span className="truncate">{loc.label}</span>
            {loc.accuracy != null && <span className="text-xs text-electric/70">±{loc.accuracy} m</span>}
            <button type="button" onClick={() => setManual(null)} aria-label="Clear location" className="ml-1 rounded-full p-0.5 hover:bg-electric/10"><X className="h-3.5 w-3.5" /></button>
          </span>
        )}
      </div>
      {!busy && status !== "idle" && <p className="text-sm text-amber-700">{message}</p>}
    </div>
  );
}
