"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { PageHeader, Card, DataTable } from "@/components/ui/data";
import { EmptyState, SampleBadge, StatusBadge } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { LinkButton } from "@/components/ui/button";
import { BarsChart } from "@/components/charts/Charts";
import { LocationPicker } from "@/features/search/LocationPicker";
import { useUserLocation } from "@/hooks/useUserLocation";
import { api } from "@/lib/api";
import { km, pkr, timeAgo } from "@/lib/utils";
import type { Medicine, Offer, Page } from "@/types/api";

function Compare() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get("medicine");
  const [sort, setSort] = useState<"price" | "nearest" | "stock">("price");
  const [term, setTerm] = useState("");
  const geo = useUserLocation();
  const pick = useQuery({ queryKey: ["med-pick", term], enabled: term.length > 1, queryFn: () => api<Page<Medicine>>("/medicines", { query: { q: term, page_size: 8 } }) });
  const med = useQuery({ queryKey: ["medicine", id], enabled: !!id, queryFn: () => api<Medicine>(`/medicines/${id}`) });
  const offers = useQuery({ queryKey: ["availability", id, sort, geo.loc?.lat], enabled: !!id && geo.ready, queryFn: () => api<Offer[]>(`/medicines/${id}/availability`, { query: { sort, lat: geo.loc?.lat, lng: geo.loc?.lng } }) });
  const prices = offers.data?.map((o) => o.price) || [];
  return (
    <>
      <PageHeader title="Medicine price comparison" subtitle={med.data ? `${med.data.brand_name} ${med.data.strength} — ${med.data.generic_name}` : "Choose a medicine to compare prices across verified pharmacies"} />
      <Card className="mb-6">
        <Input label="Medicine" placeholder="Type a medicine name…" value={term} onChange={(e) => setTerm(e.target.value)} />
        {pick.data && term && <ul className="mt-2 divide-y divide-navy-900/5 rounded-xl border border-navy-900/5">{pick.data.items.map((m) => (
          <li key={m.id}><button className="w-full px-4 py-2.5 text-left text-sm hover:bg-ice-50" onClick={() => { setTerm(""); router.replace(`/customer/compare?medicine=${m.id}`); }}>{m.brand_name} {m.strength} <span className="text-navy-900/50">· {m.generic_name}</span></button></li>
        ))}</ul>}
        <div className="mt-4"><LocationPicker {...geo} /></div>
      </Card>
      {!id ? <div className="card"><EmptyState art="search" title="Pick a medicine to compare" /></div> : (
        <>
          {prices.length > 0 && (
            <div className="mb-6 grid gap-4 sm:grid-cols-3">
              {[["Lowest", Math.min(...prices)], ["Average", prices.reduce((a, b) => a + b, 0) / prices.length], ["Highest", Math.max(...prices)]].map(([l, v]) => (
                <div key={l as string} className="card p-5"><p className="text-sm text-navy-900/60">{l} price</p><p className="font-display text-2xl font-bold">{pkr(v as number)}</p></div>
              ))}
            </div>
          )}
          {offers.data && offers.data.length > 1 && <Card title="Price by pharmacy" className="mb-6"><BarsChart horizontal data={offers.data.map((o) => ({ name: o.pharmacy.name.replace("[Sample] ", ""), price: o.price }))} x="name" series={[{ key: "price", label: "Price (Rs)" }]} height={Math.max(200, offers.data.length * 36)} /></Card>}
          <div className="mb-3 flex gap-2">{(["price", "nearest", "stock"] as const).map((s) => <button key={s} onClick={() => setSort(s)} className={`rounded-xl px-3 py-1.5 text-sm font-medium ${sort === s ? "bg-navy-900 text-white" : "bg-white shadow-card"}`}>{s === "price" ? "Lowest price" : s === "nearest" ? "Nearest" : "Highest stock"}</button>)}</div>
          <DataTable rows={offers.data} loading={offers.isLoading} error={offers.error} rowKey={(o) => o.inventory_id} empty={{ title: "Not in stock at any verified pharmacy" }} columns={[
            { key: "p", header: "Pharmacy", cell: (o) => <span className="flex items-center gap-2 font-semibold">{o.pharmacy.name}{o.pharmacy.is_sample_data && <SampleBadge />}</span> },
            { key: "c", header: "Area", cell: (o) => `${o.pharmacy.address_line}, ${o.pharmacy.city}` },
            { key: "d", header: "Distance", cell: (o) => km(o.distance_km) || "—" },
            { key: "pr", header: "Price", cell: (o) => <strong>{pkr(o.price)}</strong> },
            { key: "s", header: "Stock", cell: (o) => <StatusBadge status={o.stock_status} /> },
            { key: "u", header: "Updated", cell: (o) => timeAgo(o.last_stock_update_at) },
            { key: "a", header: "", cell: (o) => <LinkButton size="sm" href={`/customer/reserve?inventory=${o.inventory_id}&pharmacy=${o.pharmacy.id}&medicine=${id}`}>Reserve</LinkButton> },
          ]} />
        </>
      )}
    </>
  );
}
export default function ComparePage() { return <Suspense><Compare /></Suspense>; }
