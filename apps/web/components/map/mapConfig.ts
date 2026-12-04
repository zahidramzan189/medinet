/**
 * Map building blocks shared by every MediNet map: base map styles, routing and small helpers.
 * Everything here is free and needs no API key. Each provider is also listed in next.config.mjs (CSP).
 */

export type BaseMapId = "streets" | "detailed" | "satellite";

export interface BaseMap {
  id: BaseMapId;
  label: string;
  url: string;
  subdomains?: string;
  maxNativeZoom: number;
  attribution: string;
  /** Extra transparent layer drawn on top (road + place names over satellite photos). */
  labelsUrl?: string;
}

const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const ESRI = "Tiles &copy; Esri";

export const BASEMAPS: Record<BaseMapId, BaseMap> = {
  // Standard OpenStreetMap: every road, street name, colony/sector, shop, mosque and hospital. No API key.
  streets: {
    id: "streets", label: "Map",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    maxNativeZoom: 19, attribution: OSM,
  },
  // Esri street map: cleaner colours, larger road names. No API key.
  detailed: {
    id: "detailed", label: "Streets",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    maxNativeZoom: 19, attribution: `${ESRI}, HERE, Garmin, ${OSM}`,
  },
  // Esri satellite photos with place names on top. No API key.
  satellite: {
    id: "satellite", label: "Satellite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    maxNativeZoom: 19,
    attribution: `Imagery ${ESRI}, Maxar, Earthstar Geographics`,
    labelsUrl: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
  },
};

export const MAX_ZOOM = 20;

// ---------------------------------------------------------------- routing
export type TravelMode = "car" | "motorbike" | "walk";

export const TRAVEL_MODES: { id: TravelMode; label: string }[] = [
  { id: "car", label: "Car" },
  { id: "motorbike", label: "Bike" },
  { id: "walk", label: "Walk" },
];

/** FOSSGIS public OSRM servers (routing.openstreetmap.de): car, bicycle and foot profiles. */
const ROUTER: Record<TravelMode, string> = {
  car: "https://routing.openstreetmap.de/routed-car/route/v1/driving",
  motorbike: "https://routing.openstreetmap.de/routed-car/route/v1/driving", // motorbikes use the road network
  walk: "https://routing.openstreetmap.de/routed-foot/route/v1/driving",
};

export interface LatLng { lat: number; lng: number }

export interface RouteStep { text: string; distance: number; type: string; modifier?: string }

export interface RouteResult {
  coords: [number, number][]; // [lat, lng]
  distanceKm: number;
  durationMin: number;
  steps: RouteStep[];
}

interface OsrmStep {
  distance: number; name: string; ref?: string;
  maneuver: { type: string; modifier?: string; exit?: number };
}
interface OsrmResponse {
  code: string; message?: string;
  routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] }; legs: { steps: OsrmStep[] }[] }[];
}

export async function fetchRoute(from: LatLng, to: LatLng, mode: TravelMode, signal?: AbortSignal): Promise<RouteResult> {
  const url = `${ROUTER[mode]}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true&alternatives=false`;
  const r = await fetch(url, { signal, headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error(r.status === 429 ? "The route service is busy. Try again in a minute." : `Route service error (${r.status}).`);
  const data = (await r.json()) as OsrmResponse;
  const route = data.routes?.[0];
  if (data.code !== "Ok" || !route) throw new Error(data.code === "NoRoute" ? "No road route was found to this pharmacy." : data.message || "Could not plan a route.");
  const steps = route.legs.flatMap((l) => l.steps)
    .filter((s, i, all) => s.distance > 0 || s.maneuver.type === "arrive" || i === 0)
    .map((s) => ({ text: stepText(s), distance: s.distance, type: s.maneuver.type, modifier: s.maneuver.modifier }));
  let durationMin = route.duration / 60;
  if (mode === "motorbike") durationMin *= 0.85; // bikes slip through city traffic a little faster than cars
  return {
    coords: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    distanceKm: route.distance / 1000,
    durationMin,
    steps,
  };
}

const TURN: Record<string, string> = {
  uturn: "Make a U-turn", "sharp right": "Turn sharp right", right: "Turn right", "slight right": "Bear right",
  straight: "Go straight", "slight left": "Bear left", left: "Turn left", "sharp left": "Turn sharp left",
};

function stepText(s: OsrmStep): string {
  const road = s.name || s.ref || "";
  const onto = road ? ` onto ${road}` : "";
  const m = s.maneuver.modifier;
  switch (s.maneuver.type) {
    case "depart": return road ? `Start on ${road}` : "Start";
    case "arrive": return "Arrive at the pharmacy";
    case "roundabout": case "rotary": case "roundabout turn":
      return `At the roundabout, take the ${ordinal(s.maneuver.exit)} exit${onto}`;
    case "exit roundabout": case "exit rotary": return `Leave the roundabout${onto}`;
    case "continue": case "new name": return road ? `Continue on ${road}` : "Continue straight";
    case "fork": return `Keep ${m?.includes("left") ? "left" : "right"} at the fork${onto}`;
    case "merge": return `Merge${onto}`;
    case "on ramp": return `Take the ramp${onto}`;
    case "off ramp": return `Take the exit${onto}`;
    case "end of road": return `At the end of the road, ${(TURN[m || ""] || "turn").toLowerCase()}${onto}`;
    default: return `${TURN[m || ""] || "Continue"}${onto}`;
  }
}

function ordinal(n?: number) {
  if (!n) return "next";
  return ["", "1st", "2nd", "3rd"][n] || `${n}th`;
}

// ---------------------------------------------------------------- helpers
export function distanceKm(a: LatLng, b: LatLng) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function fmtDuration(min: number) {
  const m = Math.max(1, Math.round(min));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

export function fmtMeters(m: number) {
  return m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`;
}

/** Opens turn-by-turn voice navigation in the Google Maps app (or website) on any phone. */
export function googleNavUrl(to: LatLng, from?: LatLng | null, mode: TravelMode = "car") {
  const travel = mode === "walk" ? "walking" : mode === "motorbike" ? "two-wheeler" : "driving";
  const origin = from ? `&origin=${from.lat},${from.lng}` : "";
  return `https://www.google.com/maps/dir/?api=1${origin}&destination=${to.lat},${to.lng}&travelmode=${travel}`;
}

export interface PlaceHit { name: string; detail: string; lat: number; lng: number }

/** Area / road / landmark search in Pakistan (OpenStreetMap Nominatim). */
export async function searchPlaces(q: string, near?: LatLng | null, signal?: AbortSignal): Promise<PlaceHit[]> {
  const bias = near ? `&viewbox=${near.lng - 0.6},${near.lat + 0.6},${near.lng + 0.6},${near.lat - 0.6}` : "";
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=pk&addressdetails=0${bias}&q=${encodeURIComponent(q)}`,
    { signal, headers: { Accept: "application/json" } });
  if (!r.ok) return [];
  const rows = (await r.json()) as { display_name: string; name?: string; lat: string; lon: string }[];
  return rows.map((x) => {
    const parts = x.display_name.split(", ");
    return { name: x.name || parts[0], detail: parts.slice(1, 4).join(", "), lat: +x.lat, lng: +x.lon };
  });
}