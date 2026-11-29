"use client";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { SearchBar } from "./SearchBar";
import { ResultCard } from "./ResultCard";
import { LocationPicker } from "./LocationPicker";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { api } from "@/lib/api";
import { useUserLocation } from "@/hooks/useUserLocation";
import type { Category, SearchResponse } from "@/types/api";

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
              {res.data.results.length === 0 ? <div className="card"><EmptyState art="search" title="No verified matches" body="Check the spelling or try the generic name. We only show medicines from the verified catalog." /></div>
                : <div className="space-y-4">{res.data.results.map((r) => <ResultCard key={r.medicine.id} r={r} />)}</div>}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
