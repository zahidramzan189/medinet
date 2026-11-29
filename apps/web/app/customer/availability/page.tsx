"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { PageHeader, Card } from "@/components/ui/data";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { PharmacyMap } from "@/components/map/PharmacyMap";
import { OfferRow } from "@/features/search/ResultCard";
import { LocationPicker } from "@/features/search/LocationPicker";
import { useUserLocation } from "@/hooks/useUserLocation";
import { api } from "@/lib/api";
import type { Medicine, Offer } from "@/types/api";

function Availability() {
  const id = useSearchParams().get("medicine");
  const geo = useUserLocation();
  const med = useQuery({ queryKey: ["medicine", id], enabled: !!id, queryFn: () => api<Medicine>(`/medicines/${id}`) });
  const offers = useQuery({ queryKey: ["availability-all", id, geo.loc?.lat], enabled: !!id && geo.ready, queryFn: () => api<Offer[]>(`/medicines/${id}/availability`, { query: { sort: "nearest", include_out_of_stock: true, lat: geo.loc?.lat, lng: geo.loc?.lng } }) });
  if (!id) return <div className="card"><EmptyState art="search" title="Open a medicine to see its availability" /></div>;
  const inStock = offers.data?.filter((o) => o.available_quantity > 0) || [];
  return (
    <>
      <PageHeader title="Medicine availability" subtitle={med.data ? `${med.data.brand_name} ${med.data.strength} across the network` : ""} />
      <div className="mb-4"><LocationPicker {...geo} /></div>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="card p-5"><p className="text-sm text-navy-900/60">Listed at</p><p className="text-2xl font-bold">{offers.data?.length ?? "—"} pharmacies</p></div>
        <div className="card p-5"><p className="text-sm text-navy-900/60">In stock now</p><p className="text-2xl font-bold text-success">{inStock.length}</p></div>
        <div className="card p-5"><p className="text-sm text-navy-900/60">Out of stock</p><p className="text-2xl font-bold text-danger">{(offers.data?.length || 0) - inStock.length}</p></div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Map">{offers.data ? <PharmacyMap pharmacies={inStock.map((o) => ({ ...o.pharmacy, distance_km: o.distance_km }))} user={geo.loc} height={460} /> : <Skeleton className="h-[460px]" />}</Card>
        <Card title="Pharmacies">{offers.data?.length ? <div className="space-y-2">{offers.data.map((o) => <OfferRow key={o.inventory_id} offer={o} medicineId={Number(id)} />)}</div> : <p className="text-sm text-navy-900/60">No pharmacies list this medicine.</p>}</Card>
      </div>
    </>
  );
}
export default function AvailabilityPage() { return <Suspense><Availability /></Suspense>; }
