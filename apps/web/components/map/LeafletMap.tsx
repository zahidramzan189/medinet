"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { Circle, MapContainer, Marker, Polyline, Popup, Tooltip, ZoomControl, useMapEvents } from "react-leaflet";
import {
  ArrowLeft, ArrowRight, ArrowUp, Bike, Car, Clock, CornerUpLeft, CornerUpRight, Crosshair, Expand, Flag, Footprints,
  Layers, Loader2, LocateFixed, MapPin, Minimize2, Navigation, RotateCw, Route as RouteIcon, Search, Truck, X,
} from "lucide-react";
import { km } from "@/lib/utils";
import type { Pharmacy } from "@/types/api";
import { BaseTiles } from "./BaseTiles";
import {
  BASEMAPS, MAX_ZOOM, TRAVEL_MODES, distanceKm, fetchRoute, fmtDuration, fmtMeters, googleNavUrl, searchPlaces,
  type BaseMapId, type LatLng, type PlaceHit, type RouteResult, type RouteStep, type TravelMode,
} from "./mapConfig";
import type { MapProps } from "./PharmacyMap";

const PAKISTAN = { lat: 30.3753, lng: 69.3451 };
const toLL = (p: Pharmacy): LatLng => ({ lat: p.latitude, lng: p.longitude });

// ---------------------------------------------------------------- icons
const pinIcon = (verified: boolean, selected: boolean) => {
  const w = selected ? 44 : 36, h = selected ? 56 : 46;
  const fill = verified ? "url(#mn-g)" : "#94A3B8";
  return L.divIcon({
    className: "mn-pin",
    html: `<svg width="${w}" height="${h}" viewBox="0 0 36 46" style="filter:drop-shadow(0 6px 8px rgba(8,17,30,.35))">
      <defs><linearGradient id="mn-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#13A06E"/><stop offset="1" stop-color="#0B724E"/></linearGradient></defs>
      <path d="M18 45s16-15.6 16-27A16 16 0 1 0 2 18c0 11.4 16 27 16 27z" fill="${fill}" stroke="#fff" stroke-width="2.5"/>
      <path d="M15 9h6v6h6v6h-6v6h-6v-6H9v-6h6z" fill="#fff"/></svg>`,
    iconSize: [w, h], iconAnchor: [w / 2, h], popupAnchor: [0, -h + 4], tooltipAnchor: [0, -h + 2],
  });
};
const meIcon = L.divIcon({ className: "", html: '<span class="mn-me"><span></span></span>', iconSize: [22, 22], iconAnchor: [11, 11] });
const placeIcon = L.divIcon({
  className: "mn-pin",
  html: `<svg width="30" height="40" viewBox="0 0 36 46" style="filter:drop-shadow(0 4px 6px rgba(8,17,30,.35))"><path d="M18 45s16-15.6 16-27A16 16 0 1 0 2 18c0 11.4 16 27 16 27z" fill="#D63A3A" stroke="#fff" stroke-width="2.5"/><circle cx="18" cy="18" r="6" fill="#fff"/></svg>`,
  iconSize: [30, 40], iconAnchor: [15, 40], popupAnchor: [0, -36],
});

// ---------------------------------------------------------------- geolocation
function geoMessage(e: GeolocationPositionError | Error) {
  if (typeof window !== "undefined" && !window.isSecureContext) return "GPS only works on https or http://localhost.";
  if ("code" in e) {
    if (e.code === 1) return "Location permission is blocked. Allow location for this site in your browser settings.";
    if (e.code === 2) return "Your location is not available. Turn on GPS / Location and try again.";
    if (e.code === 3) return "Getting your location took too long. Try again outdoors or near a window.";
  }
  return e.message || "Could not get your location.";
}
function getPosition(): Promise<LatLng & { acc: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This browser cannot share your location."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });
}

function MapEvents({ onZoom, onClick }: { onZoom: (z: number) => void; onClick: () => void }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()), click: onClick });
  return null;
}

// ---------------------------------------------------------------- map
export default function LeafletMap({ pharmacies, center, user, height = 420, onSelect, focus, showSearch, popupExtra }: MapProps) {
  const [map, setMap] = useState<L.Map | null>(null);
  const [base, setBase] = useState<BaseMapId>("streets");
  const [layersOpen, setLayersOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [zoom, setZoom] = useState(12);
  const [gps, setGps] = useState<(LatLng & { acc: number }) | null>(null);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [place, setPlace] = useState<PlaceHit | null>(null);
  // route state
  const [dest, setDest] = useState<Pharmacy | null>(null);
  const [mode, setMode] = useState<TravelMode>("car");
  const [routeOrigin, setRouteOrigin] = useState<LatLng | null>(null);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [routing, setRouting] = useState(false);
  const [routeErr, setRouteErr] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const markers = useRef(new Map<number, L.Marker>());
  const wrap = useRef<HTMLDivElement>(null);
  const fittedRoute = useRef("");

  const me: LatLng | null = gps ?? user ?? null;
  const compact = height < 300 && !full;
  const searchOn = (showSearch ?? height >= 300) || full;
  const idsKey = pharmacies.map((p) => p.id).join(",");
  const start = center || user || (pharmacies[0] ? toLL(pharmacies[0]) : PAKISTAN);

  const wide = () => (wrap.current?.clientWidth ?? 0) >= 640;

  /** Show the user and the nearest pharmacies (not the whole country) at a street-readable zoom. */
  const fitAll = useCallback(() => {
    if (!map) return;
    let list = pharmacies;
    if (me && list.length > 5) list = [...list].sort((a, b) => distanceKm(me, toLL(a)) - distanceKm(me, toLL(b))).slice(0, 5);
    const pts: [number, number][] = list.map((p) => [p.latitude, p.longitude]);
    if (me) pts.push([me.lat, me.lng]);
    if (!pts.length) { map.setView([start.lat, start.lng], center || user ? 14 : 5); return; }
    if (pts.length === 1) { map.setView(pts[0], 16); return; }
    map.fitBounds(L.latLngBounds(pts), { padding: [56, 56], maxZoom: 16 });
  }, [map, pharmacies, me, start.lat, start.lng, center, user]);

  useEffect(() => { if (!dest) fitAll(); }, [map, idsKey, user?.lat, user?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  // Full-screen mode: resize Leaflet and allow Esc to leave.
  useEffect(() => {
    const t = setTimeout(() => map?.invalidateSize(), 60);
    if (!full) return () => clearTimeout(t);
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setFull(false); };
    window.addEventListener("keydown", esc);
    return () => { clearTimeout(t); window.removeEventListener("keydown", esc); };
  }, [full, map]);

  const flash = (msg: string) => { setNotice(msg); window.setTimeout(() => setNotice((n) => (n === msg ? null : n)), 6000); };

  const locate = useCallback(async () => {
    setLocating(true);
    try {
      const p = await getPosition();
      setGps(p);
      map?.flyTo([p.lat, p.lng], Math.max(map.getZoom(), 16), { duration: 0.8 });
      if (dest) setRouteOrigin(p);
      return p;
    } catch (e) {
      flash(geoMessage(e as GeolocationPositionError));
      return null;
    } finally { setLocating(false); }
  }, [map, dest]);

  const showPharmacy = useCallback((p: Pharmacy) => {
    setSelectedId(p.id);
    onSelect?.(p);
    if (!map) return;
    map.flyTo([p.latitude, p.longitude], Math.max(map.getZoom(), 17), { duration: 0.8 });
    window.setTimeout(() => markers.current.get(p.id)?.openPopup(), 850);
  }, [map, onSelect]);

  const startRoute = useCallback(async (p: Pharmacy) => {
    map?.closePopup();
    setSelectedId(p.id);
    setDest(p);
    setRoute(null);
    setRouteErr(null);
    fittedRoute.current = "";
    let origin: LatLng | null = me;
    if (!origin) {
      setRouting(true);
      try { origin = await getPosition(); setGps(origin as LatLng & { acc: number }); }
      catch (e) { setRouting(false); setRouteErr(`${geoMessage(e as GeolocationPositionError)} You can still open the route in Google Maps.`); return; }
    }
    setRouteOrigin(origin);
  }, [map, me]);

  const clearRoute = () => { setDest(null); setRoute(null); setRouteErr(null); setRouteOrigin(null); setLive(false); setRouting(false); };

  // Plan (or re-plan) the route whenever the destination, travel mode or starting point changes.
  useEffect(() => {
    if (!dest || !routeOrigin) return;
    const ac = new AbortController();
    let cancelled = false, timedOut = false;
    const t = window.setTimeout(() => { timedOut = true; ac.abort(); }, 15000);
    setRouting(true);
    setRouteErr(null);
    fetchRoute(routeOrigin, toLL(dest), mode, ac.signal)
      .then((r) => {
        if (cancelled) return;
        setRoute(r);
        const key = `${dest.id}-${mode}`;
        if (map && fittedRoute.current !== key && !live) {
          fittedRoute.current = key;
          map.fitBounds(L.latLngBounds(r.coords), wide()
            ? { paddingTopLeft: [370, 70], paddingBottomRight: [70, 40], maxZoom: 17 }
            : { paddingTopLeft: [30, searchOn ? 80 : 30], paddingBottomRight: [30, 280], maxZoom: 17 });
        }
      })
      .catch((e: Error) => {
        if (cancelled) return;
        setRoute(null);
        setRouteErr(timedOut ? "The route service did not answer. Check your internet, or open the route in Google Maps." : e.message);
      })
      .finally(() => { window.clearTimeout(t); if (!cancelled) setRouting(false); });
    return () => { cancelled = true; window.clearTimeout(t); ac.abort(); };
  }, [dest, mode, routeOrigin]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Follow me": keep the blue dot on the map and re-plan once the user has moved ~80 m.
  useEffect(() => {
    if (!live || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition((p) => {
      const pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
      setGps(pos);
      setRouteOrigin((prev) => (!prev || distanceKm(prev, pos) > 0.08 ? pos : prev));
      map?.setView([pos.lat, pos.lng], Math.max(map.getZoom(), 17), { animate: true });
    }, (e) => { setLive(false); flash(geoMessage(e)); }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [live, map]);

  // Requests from the page (list item "Show on map" / "Route").
  useEffect(() => {
    if (!focus || !map) return;
    const p = pharmacies.find((x) => x.id === focus.id);
    if (!p) return;
    if (focus.route) startRoute(p); else showPharmacy(p);
  }, [focus?.n, map]); // eslint-disable-line react-hooks/exhaustive-deps

  const showLabels = zoom >= 15 && pharmacies.length <= 40;
  const ctrl = "grid h-10 w-10 place-items-center rounded-xl border border-navy-900/10 bg-white/95 text-navy-900 shadow-lift backdrop-blur transition hover:text-electric disabled:opacity-60";

  return (
    <div
      ref={wrap}
      className={full ? "fixed inset-0 z-[70] bg-white" : "relative isolate"}
      style={{ height: full ? "100dvh" : height }}
    >
      <MapContainer
        ref={setMap}
        center={[start.lat, start.lng]}
        zoom={pharmacies.length || user || center ? 13 : 5}
        maxZoom={MAX_ZOOM}
        zoomControl={false}
        scrollWheelZoom
        style={{ height: "100%", width: "100%" }}
        className={full ? "!rounded-none" : ""}
      >
        <BaseTiles base={base} onFallback={(b) => { setBase(b); flash("The street map could not load, switched to the standard map."); }} />
        <ZoomControl position="bottomright" />
        <MapEvents onZoom={setZoom} onClick={() => setLayersOpen(false)} />

        {route && <>
          <Polyline positions={route.coords} pathOptions={{ color: "#ffffff", weight: 10, opacity: 0.95, lineCap: "round", lineJoin: "round" }} interactive={false} />
          <Polyline positions={route.coords} pathOptions={mode === "walk"
            ? { color: "#1F5FD6", weight: 6, dashArray: "1 11", lineCap: "round" }
            : { color: "#1F5FD6", weight: 6, opacity: 0.95, lineCap: "round", lineJoin: "round" }} interactive={false} />
        </>}

        {gps && gps.acc < 1500 && <Circle center={[gps.lat, gps.lng]} radius={gps.acc} pathOptions={{ color: "#1F5FD6", weight: 1, fillOpacity: 0.08 }} interactive={false} />}
        {me && <Marker position={[me.lat, me.lng]} icon={meIcon} zIndexOffset={1000}><Popup>{gps ? "You are here (GPS)" : "Your saved location"}</Popup></Marker>}

        {place && (
          <Marker position={[place.lat, place.lng]} icon={placeIcon}>
            <Popup><strong>{place.name}</strong><br /><span className="text-xs">{place.detail}</span></Popup>
          </Marker>
        )}

        {pharmacies.map((p) => {
          const selected = p.id === selectedId || p.id === dest?.id;
          const dist = p.distance_km ?? (me ? distanceKm(me, toLL(p)) : null);
          return (
            <Marker
              key={p.id}
              position={[p.latitude, p.longitude]}
              icon={pinIcon(p.status === "approved", selected)}
              zIndexOffset={selected ? 800 : 0}
              ref={(m) => { if (m) markers.current.set(p.id, m); else markers.current.delete(p.id); }}
              eventHandlers={{ click: () => { setSelectedId(p.id); onSelect?.(p); } }}
            >
              <Tooltip key={showLabels || selected ? "on" : "off"} permanent={showLabels || selected} direction="top" className="mn-label">{p.name}</Tooltip>
              <Popup minWidth={230}>
                <div className="space-y-1.5 font-sans">
                  <p className="text-[15px] font-bold leading-tight text-navy-900">{p.name}</p>
                  <p className="!m-0 text-xs text-navy-900/60">{p.address_line}, {p.city}</p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-navy-900/80">
                    {dist != null && <span className="inline-flex items-center gap-1 font-semibold text-electric"><MapPin className="h-3.5 w-3.5" />{km(dist)} away</span>}
                    <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{p.is_24_hours ? "Open 24 hours" : p.opening_hours || "Hours not listed"}</span>
                    {p.offers_delivery && <span className="inline-flex items-center gap-1"><Truck className="h-3.5 w-3.5" />Delivery</span>}
                  </div>
                  {popupExtra?.(p)}
                  <div className="flex gap-2 pt-1.5">
                    <button type="button" onClick={() => startRoute(p)} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-electric px-3 py-2 text-xs font-semibold text-white hover:bg-electric-600">
                      <RouteIcon className="h-3.5 w-3.5" />Route
                    </button>
                    <Link href={`/customer/pharmacies/${p.id}`} className="inline-flex flex-1 items-center justify-center rounded-lg border border-navy-900/15 px-3 py-2 text-xs font-semibold !text-navy-900 hover:border-electric">
                      View
                    </Link>
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {/* ------------------------------------------------ search */}
      {searchOn && (
        <div className="absolute left-3 right-16 top-3 z-[1001] sm:right-auto sm:w-[340px]">
          <MapSearch
            pharmacies={pharmacies}
            near={me ?? (map ? { lat: map.getCenter().lat, lng: map.getCenter().lng } : null)}
            onPharmacy={showPharmacy}
            onRoute={startRoute}
            onPlace={(h) => { setPlace(h); map?.flyTo([h.lat, h.lng], 16, { duration: 0.8 }); }}
          />
        </div>
      )}

      {/* ------------------------------------------------ controls */}
      <div className="absolute right-3 top-3 z-[1001] flex flex-col gap-2">
        <div className="relative">
          <button type="button" className={ctrl} onClick={() => setLayersOpen((o) => !o)} aria-label="Map style" title="Map style"><Layers className="h-5 w-5" /></button>
          {layersOpen && (
            <div className="absolute right-12 top-0 w-36 overflow-hidden rounded-xl border border-navy-900/10 bg-white py-1 shadow-lift">
              {Object.values(BASEMAPS).map((b) => (
                <button key={b.id} type="button" onClick={() => { setBase(b.id); setLayersOpen(false); }}
                  className={`block w-full px-3 py-2 text-left text-sm hover:bg-ice ${base === b.id ? "font-semibold text-electric" : "text-navy-900"}`}>{b.label}</button>
              ))}
            </div>
          )}
        </div>
        <button type="button" className={ctrl} onClick={locate} disabled={locating} aria-label="Show my location" title="My location">
          {locating ? <Loader2 className="h-5 w-5 animate-spin" /> : <LocateFixed className="h-5 w-5" />}
        </button>
        {!compact && pharmacies.length > 1 && <button type="button" className={ctrl} onClick={fitAll} aria-label="Show nearby pharmacies" title="Show nearby pharmacies"><Crosshair className="h-5 w-5" /></button>}
        <button type="button" className={ctrl} onClick={() => setFull((f) => !f)} aria-label={full ? "Exit full screen" : "Full screen"} title={full ? "Exit full screen" : "Full screen"}>
          {full ? <Minimize2 className="h-5 w-5" /> : <Expand className="h-5 w-5" />}
        </button>
      </div>

      {notice && (
        <div className="absolute inset-x-3 top-16 z-[1002] mx-auto max-w-md rounded-xl bg-navy-900 px-4 py-2.5 text-sm text-white shadow-lift sm:top-3 sm:left-[360px] sm:right-16 sm:mx-0">
          {notice}
        </div>
      )}

      {/* One pharmacy on the map: a direct "Route" button. */}
      {!dest && pharmacies.length === 1 && (
        <button type="button" onClick={() => startRoute(pharmacies[0])}
          className="absolute bottom-3 left-3 z-[1001] inline-flex items-center gap-2 rounded-xl bg-electric px-4 py-2.5 text-sm font-semibold text-white shadow-lift hover:bg-electric-600">
          <Navigation className="h-4 w-4" />Route to pharmacy
        </button>
      )}

      {dest && (
        <RoutePanel
          dest={dest} mode={mode} setMode={setMode} route={route} routing={routing} error={routeErr}
          origin={routeOrigin} fromGps={!!gps} live={live} setLive={setLive}
          onUseGps={locate} onClose={clearRoute} compact={compact}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- search box
function MapSearch({ pharmacies, near, onPharmacy, onRoute, onPlace }: {
  pharmacies: Pharmacy[]; near: LatLng | null;
  onPharmacy: (p: Pharmacy) => void; onRoute: (p: Pharmacy) => void; onPlace: (h: PlaceHit) => void;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [places, setPlaces] = useState<PlaceHit[]>([]);
  const [loading, setLoading] = useState(false);
  const term = q.trim().toLowerCase();

  const matches = useMemo(() => {
    if (!term) return [];
    const hit = pharmacies.filter((p) => `${p.name} ${p.address_line} ${p.city}`.toLowerCase().includes(term));
    if (near) hit.sort((a, b) => distanceKm(near, toLL(a)) - distanceKm(near, toLL(b)));
    return hit.slice(0, 6);
  }, [term, pharmacies, near]);

  // Places, roads and areas: wait until typing pauses (OpenStreetMap allows ~1 request per second).
  useEffect(() => {
    if (term.length < 3) { setPlaces([]); return; }
    const ac = new AbortController();
    const t = window.setTimeout(() => {
      setLoading(true);
      searchPlaces(q.trim(), near, ac.signal).then(setPlaces).catch(() => undefined).finally(() => setLoading(false));
    }, 550);
    return () => { window.clearTimeout(t); ac.abort(); };
  }, [term]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickFirst = () => {
    if (matches[0]) { onPharmacy(matches[0]); setOpen(false); }
    else if (places[0]) { onPlace(places[0]); setOpen(false); }
  };

  return (
    <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <div className="flex h-11 items-center gap-2 rounded-xl border border-navy-900/10 bg-white/95 px-3 shadow-lift backdrop-blur focus-within:border-electric">
        <Search className="h-4 w-4 shrink-0 text-navy-900/50" />
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); pickFirst(); } if (e.key === "Escape") setOpen(false); }}
          placeholder="Search pharmacy, area or road"
          aria-label="Search pharmacy, area or road"
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-navy-900 outline-none placeholder:text-navy-900/45"
        />
        {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-navy-900/40" />}
        {q && <button type="button" onClick={() => { setQ(""); setPlaces([]); }} aria-label="Clear search" className="text-navy-900/40 hover:text-navy-900"><X className="h-4 w-4" /></button>}
      </div>

      {open && term && (
        <div className="mt-1.5 max-h-[320px] overflow-y-auto rounded-xl border border-navy-900/10 bg-white py-1 shadow-lift">
          {matches.length > 0 && <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-navy-900/45">Pharmacies</p>}
          {matches.map((p) => (
            <div key={p.id} className="flex items-center gap-2 px-3 py-2 hover:bg-ice">
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { onPharmacy(p); setOpen(false); }}>
                <p className="truncate text-sm font-semibold text-navy-900">{p.name}</p>
                <p className="truncate text-xs text-navy-900/55">{p.address_line}, {p.city}{near ? ` · ${km(p.distance_km ?? distanceKm(near, toLL(p)))}` : ""}</p>
              </button>
              <button type="button" onClick={() => { onRoute(p); setOpen(false); }} title="Route" aria-label={`Route to ${p.name}`}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-electric-100 text-electric hover:bg-electric hover:text-white">
                <RouteIcon className="h-4 w-4" />
              </button>
            </div>
          ))}
          {places.length > 0 && <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-navy-900/45">Areas, roads &amp; places</p>}
          {places.map((h, i) => (
            <button key={`${h.lat},${h.lng},${i}`} type="button" onClick={() => { onPlace(h); setOpen(false); }}
              className="flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-ice">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
              <span className="min-w-0"><span className="block truncate text-sm text-navy-900">{h.name}</span><span className="block truncate text-xs text-navy-900/55">{h.detail}</span></span>
            </button>
          ))}
          {!matches.length && !places.length && !loading && (
            <p className="px-3 py-3 text-sm text-navy-900/55">{term.length < 3 ? "Keep typing to search areas and roads…" : "No pharmacy or place found."}</p>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- route panel
const MODE_ICON = { car: Car, motorbike: Bike, walk: Footprints } as const;

function StepIcon({ s }: { s: RouteStep }) {
  const c = "h-4 w-4";
  if (s.type === "arrive") return <Flag className={c} />;
  if (s.type.includes("roundabout") || s.type === "rotary") return <RotateCw className={c} />;
  const m = s.modifier || "";
  if (m === "uturn") return <CornerUpLeft className={c} />;
  if (m.includes("left")) return m.startsWith("slight") ? <CornerUpLeft className={c} /> : <ArrowLeft className={c} />;
  if (m.includes("right")) return m.startsWith("slight") ? <CornerUpRight className={c} /> : <ArrowRight className={c} />;
  return <ArrowUp className={c} />;
}

function RoutePanel({ dest, mode, setMode, route, routing, error, origin, fromGps, live, setLive, onUseGps, onClose, compact }: {
  dest: Pharmacy; mode: TravelMode; setMode: (m: TravelMode) => void; route: RouteResult | null; routing: boolean; error: string | null;
  origin: LatLng | null; fromGps: boolean; live: boolean; setLive: (v: boolean) => void; onUseGps: () => void; onClose: () => void; compact: boolean;
}) {
  const [stepsOpen, setStepsOpen] = useState(false);
  const mainRoad = useMemo(() => {
    if (!route) return "";
    const byRoad = new Map<string, number>();
    route.steps.forEach((s) => { const n = s.text.match(/(?:onto|on) (.+)$/)?.[1]; if (n) byRoad.set(n, (byRoad.get(n) || 0) + s.distance); });
    return [...byRoad.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  }, [route]);
  const nav = googleNavUrl(toLL(dest), origin, mode);

  return (
    <div className={`absolute z-[1001] flex flex-col overflow-hidden border border-navy-900/10 bg-white shadow-lift
      inset-x-0 bottom-0 max-h-[62%] rounded-t-2xl
      sm:inset-x-auto sm:bottom-auto sm:left-3 sm:top-[68px] sm:max-h-[calc(100%-80px)] sm:w-[340px] sm:rounded-2xl
      ${compact ? "max-h-[88%] sm:top-3 sm:max-h-[calc(100%-24px)]" : ""}`}>
      <div className="flex items-start gap-3 border-b border-navy-900/10 p-4">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-electric-100 text-electric"><RouteIcon className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-navy-900/55">Route to</p>
          <p className="truncate font-semibold text-navy-900">{dest.name}</p>
          <p className="truncate text-xs text-navy-900/55">{dest.address_line}, {dest.city}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close route" className="rounded-lg p-1 text-navy-900/50 hover:bg-ice hover:text-navy-900"><X className="h-5 w-5" /></button>
      </div>

      <div className="space-y-3 overflow-y-auto p-4">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-ice p-1">
          {TRAVEL_MODES.map((m) => {
            const Icon = MODE_ICON[m.id];
            return (
              <button key={m.id} type="button" onClick={() => setMode(m.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition ${mode === m.id ? "bg-white text-electric shadow-card" : "text-navy-900/60 hover:text-navy-900"}`}>
                <Icon className="h-4 w-4" />{m.label}
              </button>
            );
          })}
        </div>

        {routing && !route && <p className="flex items-center gap-2 text-sm text-navy-900/60"><Loader2 className="h-4 w-4 animate-spin" />Finding the best route…</p>}
        {error && <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}

        {route && (
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-navy-900">{fmtDuration(route.durationMin)}</span>
              <span className="text-sm font-medium text-navy-900/60">({km(route.distanceKm)})</span>
              {routing && <Loader2 className="h-4 w-4 animate-spin text-navy-900/40" />}
            </div>
            {mainRoad && <p className="text-sm text-navy-900/60">Mostly via {mainRoad}</p>}
            <p className="mt-1 text-xs text-navy-900/45">Estimated time without live traffic.</p>
          </div>
        )}

        <p className="text-xs text-navy-900/55">
          {fromGps ? "From your current GPS location." : origin ? "From your saved location." : "Waiting for your location…"}{" "}
          {!fromGps && <button type="button" onClick={onUseGps} className="font-semibold text-electric hover:underline">Use my GPS</button>}
        </p>

        <div className="flex gap-2">
          <a href={nav} target="_blank" rel="noopener noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-electric px-4 py-2.5 text-sm font-semibold text-white hover:bg-electric-600">
            <Navigation className="h-4 w-4" />Start navigation
          </a>
          {route && (
            <button type="button" onClick={() => setLive(!live)} aria-pressed={live}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-semibold ${live ? "border-info bg-info text-white" : "border-navy-900/15 text-navy-900 hover:border-electric"}`}>
              <LocateFixed className="h-4 w-4" />{live ? "Following" : "Follow me"}
            </button>
          )}
        </div>
        <p className="text-[11px] text-navy-900/45">&ldquo;Start navigation&rdquo; opens Google Maps with voice turn-by-turn directions.</p>

        {route && route.steps.length > 0 && (
          <div className="border-t border-navy-900/10 pt-3">
            <button type="button" onClick={() => setStepsOpen((o) => !o)} className="text-sm font-semibold text-electric hover:underline">
              {stepsOpen ? "Hide" : "Show"} directions ({route.steps.length} steps)
            </button>
            {stepsOpen && (
              <ol className="mt-2 space-y-0.5">
                {route.steps.map((s, i) => (
                  <li key={i} className="flex items-start gap-3 rounded-lg px-1 py-1.5 text-sm">
                    <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-ice text-navy-900"><StepIcon s={s} /></span>
                    <span className="min-w-0 flex-1 text-navy-900">{s.text}</span>
                    {s.distance > 0 && s.type !== "arrive" && <span className="shrink-0 text-xs text-navy-900/50">{fmtMeters(s.distance)}</span>}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </div>
  );
}