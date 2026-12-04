"use client";
import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/feedback";
import type { Pharmacy } from "@/types/api";

/** Ask the map to zoom to a pharmacy (and optionally draw the route to it). Change `n` to repeat the same request. */
export interface MapFocus { id: number; route?: boolean; n: number }

export interface MapProps {
  pharmacies: Pharmacy[];
  center?: { lat: number; lng: number } | null;
  user?: { lat: number; lng: number } | null;
  height?: number;
  onSelect?: (p: Pharmacy) => void;
  focus?: MapFocus | null;
  /** Search box for pharmacies and areas. Defaults to on for maps at least 300 px tall. */
  showSearch?: boolean;
  popupExtra?: (p: Pharmacy) => ReactNode;
}

/** Leaflet touches `window`, so it is loaded only in the browser. */
export const PharmacyMap = dynamic<MapProps>(() => import("./LeafletMap"), { ssr: false, loading: () => <Skeleton className="h-[420px] w-full" /> });