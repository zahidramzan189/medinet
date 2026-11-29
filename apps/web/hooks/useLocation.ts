"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export interface Loc {
  lat: number; lng: number; label: string; source: "gps" | "manual" | "map" | "profile";
  accuracy?: number | null; address?: string | null; city?: string | null; province?: string | null;
}

/** Pakistani city centres for manual selection when GPS permission is denied or not wanted. */
export const CITY_PRESETS: Loc[] = [
  { lat: 31.5204, lng: 74.3587, label: "Lahore", source: "manual", province: "Punjab" },
  { lat: 24.8607, lng: 67.0011, label: "Karachi", source: "manual", province: "Sindh" },
  { lat: 33.6844, lng: 73.0479, label: "Islamabad", source: "manual", province: "Islamabad Capital Territory" },
  { lat: 33.5651, lng: 73.0169, label: "Rawalpindi", source: "manual", province: "Punjab" },
  { lat: 31.4504, lng: 73.135, label: "Faisalabad", source: "manual", province: "Punjab" },
  { lat: 30.1575, lng: 71.5249, label: "Multan", source: "manual", province: "Punjab" },
  { lat: 34.0151, lng: 71.5249, label: "Peshawar", source: "manual", province: "Khyber Pakhtunkhwa" },
  { lat: 25.396, lng: 68.3578, label: "Hyderabad", source: "manual", province: "Sindh" },
  { lat: 32.1877, lng: 74.1945, label: "Gujranwala", source: "manual", province: "Punjab" },
  { lat: 32.4945, lng: 74.5229, label: "Sialkot", source: "manual", province: "Punjab" },
  { lat: 30.1798, lng: 66.975, label: "Quetta", source: "manual", province: "Balochistan" },
  { lat: 29.3956, lng: 71.6836, label: "Bahawalpur", source: "manual", province: "Punjab" },
  { lat: 32.0836, lng: 72.6711, label: "Sargodha", source: "manual", province: "Punjab" },
  { lat: 27.7052, lng: 68.8574, label: "Sukkur", source: "manual", province: "Sindh" },
  { lat: 34.1688, lng: 73.2215, label: "Abbottabad", source: "manual", province: "Khyber Pakhtunkhwa" },
  { lat: 34.3700, lng: 73.4711, label: "Muzaffarabad", source: "manual", province: "Azad Jammu and Kashmir" },
  { lat: 35.9208, lng: 74.3089, label: "Gilgit", source: "manual", province: "Gilgit-Baltistan" },
];

const KEY = "medinet.location";
const EVT = "medinet:location";

export type GpsStatus = "idle" | "locating" | "refining" | "denied" | "unavailable" | "insecure" | "timeout";

export const GPS_MESSAGES: Record<GpsStatus, string> = {
  idle: "", locating: "Getting your location…", refining: "Improving accuracy…",
  denied: "Location permission was blocked. Allow location for this site in your browser's address bar, then try again — or pick your city.",
  unavailable: "Your device couldn't determine a location. Turn on Location / GPS (and Wi-Fi for better accuracy), or pick your city.",
  insecure: "Browsers only allow GPS on https:// or http://localhost. Open the site at http://localhost:3000 (or over https), or pick your city / tap the map.",
  timeout: "Locating took too long. Move near a window or turn on Wi-Fi, then try again.",
};

/** Reverse geocode with OpenStreetMap Nominatim (free, no key). Returns null on failure. */
export async function reverseGeocode(lat: number, lng: number): Promise<{ address: string; city: string | null; province: string | null } | null> {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lng}`, { headers: { Accept: "application/json" } });
    if (!r.ok) return null;
    const j = await r.json();
    const a = j.address || {};
    const city = a.city || a.town || a.city_district || a.county || a.village || null;
    const parts = [a.house_number, a.road, a.neighbourhood || a.suburb || a.quarter].filter(Boolean);
    return { address: parts.join(", ") || (j.display_name || "").split(",").slice(0, 3).join(","), city, province: a.state || null };
  } catch { return null; }
}

/**
 * Precise GPS: uses high accuracy and keeps listening for up to ~20 s, accepting the best fix
 * (stops early once accuracy ≤ 25 m). Resolves with null on failure; `onStatus` reports progress.
 */
export function getPreciseLocation(onStatus: (s: GpsStatus) => void, onProgress?: (l: { lat: number; lng: number; accuracy: number }) => void): Promise<{ lat: number; lng: number; accuracy: number } | null> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) { onStatus("unavailable"); return resolve(null); }
    if (!window.isSecureContext) { onStatus("insecure"); return resolve(null); }
    onStatus("locating");
    let best: GeolocationPosition | null = null;
    let done = false;
    const finish = (status: GpsStatus) => {
      if (done) return; done = true;
      navigator.geolocation.clearWatch(id); clearTimeout(timer);
      onStatus(best ? "idle" : status);
      resolve(best ? { lat: best.coords.latitude, lng: best.coords.longitude, accuracy: Math.round(best.coords.accuracy) } : null);
    };
    const id = navigator.geolocation.watchPosition(
      (p) => {
        if (!best || p.coords.accuracy < best.coords.accuracy) {
          best = p;
          onProgress?.({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) });
        }
        if (p.coords.accuracy <= 25) finish("idle"); else onStatus("refining");
      },
      (e) => finish(e.code === e.PERMISSION_DENIED ? "denied" : e.code === e.TIMEOUT ? "timeout" : "unavailable"),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
    const timer = setTimeout(() => finish("timeout"), 20000);
  });
}

function read(): Loc | null {
  try { const s = localStorage.getItem(KEY); return s ? (JSON.parse(s) as Loc) : null; } catch { return null; }
}

/**
 * Shared "current location" for search, maps and the assistant. Persisted in localStorage and kept in sync
 * across components/tabs. Never requested automatically — only when the user presses "Use my location".
 * `onSave` (optional) lets a page persist GPS / map picks to the signed-in user's profile.
 */
export function useLocation(opts: { fallback?: Loc | null; onSave?: (l: Loc) => void } = {}) {
  const [loc, setLoc] = useState<Loc | null>(null);
  const [status, setStatus] = useState<GpsStatus>("idle");
  const [ready, setReady] = useState(false); // true once the saved location has been read (avoids a second query)
  const onSave = useRef(opts.onSave); onSave.current = opts.onSave;

  useEffect(() => {
    setLoc(read() ?? opts.fallback ?? null);
    setReady(true);
    const sync = () => setLoc(read());
    window.addEventListener(EVT, sync); window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVT, sync); window.removeEventListener("storage", sync); };
  }, [opts.fallback?.lat, opts.fallback?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useCallback((l: Loc | null) => {
    setLoc(l);
    try { if (l) localStorage.setItem(KEY, JSON.stringify(l)); else localStorage.removeItem(KEY); } catch { /* ignore */ }
    window.dispatchEvent(new Event(EVT));
    if (l && l.source !== "manual") onSave.current?.(l);
  }, []);

  const requestGps = useCallback(async () => {
    const fix = await getPreciseLocation(setStatus, (p) => setLoc((cur) => ({ ...(cur ?? { label: "Your location", source: "gps" }), lat: p.lat, lng: p.lng, accuracy: p.accuracy, source: "gps", label: "Your location" })));
    if (!fix) return;
    const base: Loc = { lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy, label: "Your location", source: "gps" };
    save(base);
    const geo = await reverseGeocode(fix.lat, fix.lng);
    if (geo) save({ ...base, address: geo.address, city: geo.city, province: geo.province, label: geo.address || geo.city || "Your location" });
  }, [save]);

  return { loc, ready, status, message: GPS_MESSAGES[status], requestGps, setManual: save, clear: () => save(null) };
}
