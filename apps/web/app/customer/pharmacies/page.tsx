"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Navigation, Star, Truck } from "lucide-react";
import { PageHeader } from "@/components/ui/data";
import { EmptyState, SampleBadge, Skeleton } from "@/components/ui/feedback";
import { Checkbox, Input } from "@/components/ui/form";
import { PharmacyMap } from "@/components/map/PharmacyMap";
import { LocationPicker } from "@/features/search/LocationPicker";
import { useUserLocation } from "@/hooks/useUserLocation";
import { api } from "@/lib/api";
import { directionsUrl, km } from "@/lib/utils";
import type { Pharmacy } from "@/types/api";

export default function NearbyPharmacies() {
  const geo = useUserLocation();
  const [q, setQ] = useState("");
  const [delivery, setDelivery] = useState(false);
  const [open24, setOpen24] = useState(false);
  const [radius, setRadius] = useState(10);
  const list = useQuery({
    queryKey: ["pharmacies", geo.loc?.lat, geo.loc?.lng, q, delivery, open24, radius], enabled: geo.ready,
    queryFn: () => api<Pharmacy[]>("/pharmacies", { query: { lat: geo.loc?.lat, lng: geo.loc?.lng, radius_km: radius, q, delivery: delivery || undefined, open_24h: open24 || undefined, limit: 100 } }),
  });
  return (
    <>
      <PageHeader title="Nearby pharmacies" subtitle="Verified pharmacies on the map, sorted by distance when you share a location" />
      <div className="card mb-4 flex flex-wrap items-end gap-4 p-4">
        <LocationPicker {...geo} />
        <Input aria-label="Search pharmacy or area" placeholder="Search pharmacy or area" value={q} onChange={(e) => setQ(e.target.value)} className="h-10 w-56" />
        <label className="text-sm">Radius <select value={radius} onChange={(e) => setRadius(+e.target.value)} className="ml-1 rounded-lg border border-navy-900/10 px-2 py-1.5">{[2, 5, 10, 25, 50].map((r) => <option key={r} value={r}>{r} km</option>)}</select></label>
        <Checkbox label="Delivery" checked={delivery} onChange={(e) => setDelivery(e.target.checked)} />
        <Checkbox label="Open 24 hours" checked={open24} onChange={(e) => setOpen24(e.target.checked)} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="card overflow-hidden p-2">{list.data ? <PharmacyMap pharmacies={list.data} user={geo.loc} height={560} /> : <Skeleton className="h-[560px]" />}</div>
        <ul className="max-h-[580px] space-y-3 overflow-y-auto pr-1">
          {list.isLoading && [1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}
          {list.data?.length === 0 && <li className="card"><EmptyState title="No pharmacies in this area" body="Try a larger radius or another city." /></li>}
          {list.data?.map((p) => (
            <li key={p.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/customer/pharmacies/${p.id}`} className="font-semibold hover:text-electric">{p.name}</Link>
                {p.distance_km != null && <span className="shrink-0 text-sm font-semibold text-electric">{km(p.distance_km)}</span>}
              </div>
              <p className="text-sm text-navy-900/60">{p.address_line}, {p.city}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1 text-emerald-600"><BadgeCheck className="h-3.5 w-3.5" />Verified</span>
                {p.rating && <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />{p.rating}</span>}
                {p.offers_delivery && <span className="inline-flex items-center gap-1"><Truck className="h-3.5 w-3.5" />Delivery</span>}
                {p.is_sample_data && <SampleBadge />}
                <a href={directionsUrl(p.latitude, p.longitude)} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 font-semibold text-electric"><Navigation className="h-3.5 w-3.5" />Directions</a>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
