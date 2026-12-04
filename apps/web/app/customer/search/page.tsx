"use client";
import { NetworkGlobe } from "@/components/fx/NetworkGlobe";
import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { SearchBar } from "@/features/search/SearchBar";
import { api } from "@/lib/api";
import { categoryIcon } from "@/lib/utils";
import type { Category } from "@/types/api";

export default function MedicineSearch() {
  const cats = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/medicines/categories") });
  const popular = useQuery({ queryKey: ["popular"], queryFn: () => api<{ id: number; label: string; searches: number }[]>("/search/popular") });
  const history = useQuery({ queryKey: ["history"], queryFn: () => api<{ id: number; query: string }[]>("/users/me/search-history", { query: { limit: 20 } }) });
  // Show each recent search only once ("panadol" searched 4 times = 1 chip), newest first, max 6.
  const recent = (history.data || [])
    .filter((h, i, all) => all.findIndex((x) => x.query.trim().toLowerCase() === h.query.trim().toLowerCase()) === i)
    .slice(0, 6);
  return (
    <>
      <section className="relative mb-6 overflow-hidden rounded-3xl bg-hero-navy p-8 sm:p-10 min-h-[220px] [&>:not([aria-hidden])]:relative [&>:not([aria-hidden])]:z-10">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-24 hidden h-[420px] w-[420px] opacity-90 md:block"><NetworkGlobe dots={900} /></div>
        <div className="relative z-10 max-w-2xl">
          <h1 className="text-3xl font-bold text-white">Search medicines</h1>
          <p className="mb-6 mt-1 text-white/70">By brand, generic name, active ingredient, category or manufacturer — spelling mistakes are OK.</p>
          <SearchBar large dark />
        </div>
      </section>
      <div className="mt-6 flex flex-wrap gap-2 text-sm">
        {recent.map((h) => <Link key={h.id} href={`/customer/search/results?q=${encodeURIComponent(h.query)}`} className="rounded-full bg-white px-3 py-1.5 shadow-card hover:text-electric">↺ {h.query}</Link>)}
        {popular.data?.map((p) => <Link key={p.id} href={`/customer/search/results?q=${encodeURIComponent(p.label)}`} className="rounded-full bg-electric-100 px-3 py-1.5 font-medium text-electric-600">{p.label}</Link>)}
      </div>
      <h2 className="mb-4 mt-10 text-lg font-semibold">Browse by category</h2>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {cats.data?.map((c) => (
          <Link key={c.id} href={`/customer/search/results?q=${encodeURIComponent(c.name)}&category_id=${c.id}`} className="card flex flex-col items-center gap-3 p-5 text-center transition hover:-translate-y-1 hover:shadow-lift">
            <Image src={categoryIcon(c)} alt="" width={64} height={64} /><span className="text-sm font-semibold">{c.name}</span>
          </Link>
        ))}
      </div>
    </>
  );
}