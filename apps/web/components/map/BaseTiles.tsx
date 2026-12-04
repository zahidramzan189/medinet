"use client";
import { useRef } from "react";
import { TileLayer } from "react-leaflet";
import { BASEMAPS, MAX_ZOOM, type BaseMapId } from "./mapConfig";

/**
 * Base map tiles with automatic fallback: if the chosen style cannot load (blocked network, provider down),
 * it switches to standard OpenStreetMap instead of leaving a blank grey map.
 */
export function BaseTiles({ base, onFallback }: { base: BaseMapId; onFallback?: (b: BaseMapId) => void }) {
  const m = BASEMAPS[base];
  const stats = useRef({ base, ok: 0, failed: 0 });
  if (stats.current.base !== base) stats.current = { base, ok: 0, failed: 0 }; // count each style separately
  const handlers = {
    tileload: () => { stats.current.ok += 1; },
    tileerror: () => {
      stats.current.failed += 1;
      if (base !== "detailed" && stats.current.failed >= 4 && stats.current.ok === 0) onFallback?.("detailed");
    },
  };
  return (
    <>
      <TileLayer
        key={m.id}
        url={m.url}
        attribution={m.attribution}
        subdomains={m.subdomains || "abc"}
        maxZoom={MAX_ZOOM}
        maxNativeZoom={m.maxNativeZoom}
        eventHandlers={handlers}
      />
      {m.labelsUrl && <TileLayer key={`${m.id}-labels`} url={m.labelsUrl} subdomains="abcd" maxZoom={MAX_ZOOM} maxNativeZoom={20} zIndex={5} />}
    </>
  );
}