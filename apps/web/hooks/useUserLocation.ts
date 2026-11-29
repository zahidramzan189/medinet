"use client";
import { useCallback, useMemo } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { User } from "@/types/api";
import { useLocation, type Loc } from "./useLocation";

/** useLocation + the signed-in user's saved location as default, and GPS / map picks saved to their profile. */
export function useUserLocation() {
  const { user, setUser } = useAuth();
  const p = user?.profile;
  const fallback = useMemo<Loc | null>(() => (p?.latitude != null && p?.longitude != null
    ? { lat: p.latitude, lng: p.longitude, label: p.address_line || p.city || "Saved location", source: "profile", city: p.city ?? null }
    : null), [p?.latitude, p?.longitude, p?.address_line, p?.city]);

  const onSave = useCallback((l: Loc) => {
    if (!user || user.role !== "customer") return;
    const body: Record<string, unknown> = { latitude: l.lat, longitude: l.lng };
    if (l.city) body.city = l.city;
    if (l.province) body.province = l.province;
    if (l.address) body.address_line = l.address.slice(0, 255);
    api<User>("/auth/me", { method: "PATCH", body }).then(setUser).catch(() => undefined);
  }, [user, setUser]);

  return useLocation({ fallback, onSave });
}
