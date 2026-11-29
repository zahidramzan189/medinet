"use client";
import { use, useState } from "react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Clock, Heart, Navigation, Phone, Star, Truck } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, DataTable } from "@/components/ui/data";
import { ErrorState, SampleBadge, Skeleton, StatusBadge } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { PharmacyMap } from "@/components/map/PharmacyMap";
import { api } from "@/lib/api";
import { directionsUrl, fmtDate, pkr, timeAgo } from "@/lib/utils";
import type { InventoryItem, Pharmacy } from "@/types/api";

export default function PharmacyDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const [q, setQ] = useState("");
  const p = useQuery({ queryKey: ["pharmacy", id], queryFn: () => api<Pharmacy>(`/pharmacies/${id}`) });
  const inv = useQuery({ queryKey: ["pharmacy-inv", id, q], queryFn: () => api<InventoryItem[]>(`/pharmacies/${id}/inventory`, { query: { q } }) });
  const reviews = useQuery({ queryKey: ["reviews", id], queryFn: () => api<{ id: number; rating: number; comment: string | null; author: string; created_at: string }[]>(`/pharmacies/${id}/reviews`) });
  if (p.error) return <ErrorState error={p.error} />;
  if (!p.data) return <Skeleton className="h-96" />;
  const ph = p.data;
  const fav = async () => { try { await api("/users/me/favorites", { method: "POST", body: { pharmacy_id: ph.id } }); toast.success("Pharmacy saved"); } catch (e) { toast.error(e); } };
  return (
    <div className="space-y-6">
      <div className="card overflow-hidden">
        <div className="relative h-48 sm:h-60">
          <Image src={ph.image_url || "/assets/pharmacy/storefront-1.svg"} alt={`Illustration representing ${ph.name}`} fill className="object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-navy-950/80 to-transparent" />
          <div className="absolute bottom-5 left-6 text-white">
            <div className="flex items-center gap-2"><h1 className="text-3xl font-bold">{ph.name}</h1>{ph.is_sample_data && <SampleBadge />}</div>
            <p className="text-white/80">{ph.address_line}, {ph.city}, {ph.province}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-5 p-6 text-sm">
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600"><BadgeCheck className="h-4 w-4" />Verified {fmtDate(ph.verified_at)}</span>
          <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4 text-electric" />{ph.is_24_hours ? "Open 24 hours" : ph.opening_hours || "Hours not listed"}</span>
          <a href={`tel:${ph.phone}`} className="inline-flex items-center gap-1.5"><Phone className="h-4 w-4 text-electric" />{ph.phone}</a>
          {ph.offers_delivery && <span className="inline-flex items-center gap-1.5"><Truck className="h-4 w-4 text-electric" />Delivers</span>}
          {ph.rating && <span className="inline-flex items-center gap-1.5"><Star className="h-4 w-4 fill-amber-400 text-amber-400" />{ph.rating}</span>}
          <span>Pharmacist in charge: <strong>{ph.pharmacist_in_charge}</strong></span>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" size="sm" onClick={fav}><Heart className="h-4 w-4" />Save</Button>
            <LinkButton size="sm" href={directionsUrl(ph.latitude, ph.longitude)}><Navigation className="h-4 w-4" />Directions</LinkButton>
          </div>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card title="Available medicines" action={<Input aria-label="Filter medicines" placeholder="Filter…" className="h-9 w-48" value={q} onChange={(e) => setQ(e.target.value)} />}>
          <DataTable rows={inv.data} loading={inv.isLoading} error={inv.error} rowKey={(r) => r.id} empty={{ title: "No published medicines" }} columns={[
            { key: "m", header: "Medicine", cell: (r) => <><p className="font-semibold">{r.medicine.brand_name} {r.medicine.strength}</p><p className="text-xs text-navy-900/50">{r.medicine.generic_name}</p></> },
            { key: "p", header: "Price", cell: (r) => pkr(r.price) },
            { key: "s", header: "Stock", cell: (r) => <StatusBadge status={r.stock_status} /> },
            { key: "u", header: "Updated", cell: (r) => <span className="text-xs text-navy-900/50">{timeAgo(r.last_stock_update_at)}</span> },
            { key: "a", header: "", cell: (r) => r.available_quantity > 0 && <LinkButton size="sm" href={`/customer/reserve?inventory=${r.id}&pharmacy=${ph.id}&medicine=${r.medicine.id}`}>Reserve</LinkButton> },
          ]} />
        </Card>
        <div className="space-y-6">
          <Card title="Location"><PharmacyMap pharmacies={[ph]} height={240} /></Card>
          <Card title="Reviews">
            {reviews.data?.length ? <ul className="space-y-4">{reviews.data.map((r) => (
              <li key={r.id}><div className="flex gap-0.5">{Array.from({ length: r.rating }).map((_, i) => <Star key={i} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />)}</div>
                {r.comment && <p className="mt-1 text-sm">{r.comment}</p>}<p className="text-xs text-navy-900/50">{r.author} · {fmtDate(r.created_at)}</p></li>
            ))}</ul> : <p className="text-sm text-navy-900/60">No reviews yet.</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
