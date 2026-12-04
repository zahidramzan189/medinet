"use client";
import { useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Map as MapIcon, SlidersHorizontal } from "lucide-react";
import { SearchBar } from "./SearchBar";
import { ResultCard } from "./ResultCard";
import { PharmacyMap, type MapFocus } from "@/components/map/PharmacyMap";
import { LinkButton } from "@/components/ui/button";
import { LocationPicker } from "./LocationPicker";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { api } from "@/lib/api";
import { useUserLocation } from "@/hooks/useUserLocation";
import { km, pkr } from "@/lib/utils";
import type { Category, Offer, Pharmacy, SearchResponse } from "@/types/api";

const FORMS = ["tablet", "capsule", "syrup", "suspension", "injection", "cream", "ointment", "drops", "inhaler", "sachet", "gel"];

export function SearchResultsView({ basePath }: { basePath: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const q = params.get("q") || "";
  const geo = useUserLocation();
  const [showFilters, setShowFilters] = useState(false);
  const filters = useMemo(() => ({
    category_id: params.get("category_id") || "", dosage_form: params.get("dosage_form") || "", strength: params.get("strength") || "",
    min_price: params.get("min_price") || "", max_price: params.get("max_price") || "", max_distance_km: params.get("max_distance_km") || "",
    sort: params.get("sort") || "relevance", in_stock_only: params.get("in_stock_only") !== "false",
  }), [params]);
  const setParam = (k: string, v: string | boolean) => {
    const p = new URLSearchParams(params.toString());
    if (v === "" || v === null) p.delete(k); else p.set(k, String(v));
    router.replace(`${basePath}?${p.toString()}`);
  };
  const cats = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/medicines/categories") });
  const res = useQuery({
    queryKey: ["search", q, filters, geo.loc?.lat, geo.loc?.lng], enabled: q.length > 0 && geo.ready,
    queryFn: () => api<SearchResponse>("/search", { query: { q, ...filters, lat: geo.loc?.lat, lng: geo.loc?.lng } }),
  });

  // Every verified pharmacy that has at least one of the results, nearest first, with what it has.
  const stock = useMemo(() => {
    const byPharmacy = new Map<number, { pharmacy: Pharmacy; items: { name: string; medicineId: number; offer: Offer }[] }>();
    for (const r of res.data?.results || []) {
      for (const o of r.offers) {
        if (o.available_quantity <= 0) continue;
        const e = byPharmacy.get(o.pharmacy.id) || { pharmacy: { ...o.pharmacy, distance_km: o.distance_km }, items: [] };
        e.items.push({ name: `${r.medicine.brand_name} ${r.medicine.strength}`, medicineId: r.medicine.id, offer: o });
        byPharmacy.set(o.pharmacy.id, e);
      }
    }
    return [...byPharmacy.values()].sort((a, b) => (a.pharmacy.distance_km ?? 1e9) - (b.pharmacy.distance_km ?? 1e9));
  }, [res.data]);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const mapBox = useRef<HTMLDivElement>(null);
  const onMap = (pharmacyId: number, route = false) => {
    setFocus({ id: pharmacyId, route, n: Date.now() });
    mapBox.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const popupExtra = (p: Pharmacy) => {
    const e = stock.find((s) => s.pharmacy.id === p.id);
    if (!e) return null;
    return (
      <div className="space-y-1 rounded-lg bg-ice-50 p-2">
        {e.items.slice(0, 3).map((it) => (
          <div key={it.offer.inventory_id} className="flex items-center justify-between gap-2 text-xs">
            <span className="min-w-0 truncate font-medium text-navy-900">{it.name}</span>
            <span className="shrink-0 font-bold text-navy-900">{pkr(it.offer.price)}</span>
            <LinkButton size="sm" href={`/customer/reserve?inventory=${it.offer.inventory_id}&pharmacy=${p.id}&medicine=${it.medicineId}`} className="!h-7 !px-2 !text-xs">Reserve</LinkButton>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div>
      <SearchBar initial={q} basePath={basePath} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <LocationPicker {...geo} />
        <div className="flex items-center gap-2">
          <Select aria-label="Sort results" className="h-10" value={filters.sort} onChange={(e) => setParam("sort", e.target.value)}
            options={[{ value: "relevance", label: "Best match" }, { value: "nearest", label: "Nearest pharmacy" }, { value: "price", label: "Lowest price" }, { value: "stock", label: "Highest stock" }]} />
          <button onClick={() => setShowFilters((s) => !s)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-navy-900/10 bg-white px-3 text-sm font-medium lg:hidden" aria-expanded={showFilters}><SlidersHorizontal className="h-4 w-4" />Filters</button>
        </div>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[260px_1fr]">
        <aside className={`${showFilters ? "block" : "hidden"} card h-fit space-y-4 p-5 lg:block`} aria-label="Filters">
          <h2 className="font-semibold">Filters</h2>
          <Select label="Category" placeholder="All categories" value={filters.category_id} onChange={(e) => setParam("category_id", e.target.value)} options={(cats.data || []).map((c) => ({ value: c.id, label: c.name }))} />
          <Select label="Dosage form" placeholder="Any form" value={filters.dosage_form} onChange={(e) => setParam("dosage_form", e.target.value)} options={FORMS.map((f) => ({ value: f, label: f[0].toUpperCase() + f.slice(1) }))} />
          <Input label="Strength" placeholder="e.g. 500mg" defaultValue={filters.strength} onBlur={(e) => setParam("strength", e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <Input label="Min Rs" type="number" min={0} defaultValue={filters.min_price} onBlur={(e) => setParam("min_price", e.target.value)} />
            <Input label="Max Rs" type="number" min={0} defaultValue={filters.max_price} onBlur={(e) => setParam("max_price", e.target.value)} />
          </div>
          <Select label="Distance" placeholder="Any distance" value={filters.max_distance_km} disabled={!geo.loc} onChange={(e) => setParam("max_distance_km", e.target.value)}
            options={[2, 5, 10, 25, 50].map((d) => ({ value: d, label: `Within ${d} km` }))} />
          {!geo.loc && <p className="text-xs text-navy-900/50">Set a location to filter by distance.</p>}
          <Checkbox label="In stock only" checked={filters.in_stock_only} onChange={(e) => setParam("in_stock_only", e.target.checked ? "" : "false")} />
        </aside>
        <section aria-live="polite">
          {!q && <div className="card"><EmptyState art="search" title="Search for a medicine" body="Try a brand (Panadol), generic (paracetamol) or ingredient." /></div>}
          {res.isLoading && <div className="space-y-4">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-48" />)}</div>}
          {res.error && <ErrorState error={res.error} retry={res.refetch} />}
          {res.data && (
            <>
              <p className="mb-4 text-sm text-navy-900/60">{res.data.total} result{res.data.total === 1 ? "" : "s"} for “{q}”
                {res.data.did_you_mean && <> · Did you mean <Link className="font-semibold text-electric" href={`${basePath}?q=${encodeURIComponent(res.data.did_you_mean)}`}>{res.data.did_you_mean}</Link>?</>}</p>
              {stock.length > 0 && (
                <div ref={mapBox} className="card mb-5 scroll-mt-24 overflow-hidden p-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2 pt-2">
                    <h2 className="inline-flex items-center gap-2 font-semibold"><MapIcon className="h-4 w-4 text-electric" />
                      {stock.length} verified {stock.length === 1 ? "pharmacy has" : "pharmacies have"} it in stock</h2>
                    {stock[0].pharmacy.distance_km != null && <span className="text-sm text-navy-900/60">Nearest: <strong className="text-electric">{stock[0].pharmacy.name}</strong> · {km(stock[0].pharmacy.distance_km)}</span>}
                  </div>
                  <PharmacyMap pharmacies={stock.map((s) => s.pharmacy)} user={geo.loc} height={440} focus={focus} popupExtra={popupExtra} />
                  <p className="px-3 pb-1 pt-2 text-xs text-navy-900/50">Distances in the list are straight-line. Tap <strong>Route</strong> for the real road distance, time and directions.</p>
                </div>
              )}
              {res.data.results.length === 0 ? <div className="card"><EmptyState art="search" title="No verified matches" body="Check the spelling or try the generic name. We only show medicines from the verified catalog." /></div>
                : <div className="space-y-4">{res.data.results.map((r) => <ResultCard key={r.medicine.id} r={r} onMap={onMap} />)}</div>}
            </>
          )}
        </section>
      </div>
    </div>
  );
}