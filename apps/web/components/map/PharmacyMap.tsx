"use client";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/feedback";
import type { Pharmacy } from "@/types/api";

export interface MapProps { pharmacies: Pharmacy[]; center?: { lat: number; lng: number } | null; user?: { lat: number; lng: number } | null; height?: number; onSelect?: (p: Pharmacy) => void }

/** Leaflet touches `window`, so it is loaded only in the browser. */
export const PharmacyMap = dynamic<MapProps>(() => import("./LeafletMap"), { ssr: false, loading: () => <Skeleton className="h-[420px] w-full" /> });
