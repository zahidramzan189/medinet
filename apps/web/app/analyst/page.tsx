"use client";
import { NetworkGlobe } from "@/components/fx/NetworkGlobe";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Activity, Building2, Radar, Search } from "lucide-react";
import { Card, StatCard } from "@/components/ui/data";
import { Skeleton } from "@/components/ui/feedback";
import { TrendChart } from "@/components/charts/Charts";
import { api } from "@/lib/api";

export default function AnalystDashboard() {
  const t = useQuery({ queryKey: ["demand-trends", "30", ""], queryFn: () => api<{ date: string; searches: number; reserved_units: number }[]>("/analytics/demand-trends", { query: { days: 30 } }) });
  const r = useQuery({ queryKey: ["regional"], queryFn: () => api<{ city: string; pharmacies: number; listings: number; in_stock: number }[]>("/analytics/regional-availability") });
  const s = useQuery({ queryKey: ["shortages", "14"], queryFn: () => api<{ zero_result_searches: number; items: { name: string; shortage_index: number }[] }>("/analytics/shortages", { query: { days: 14 } }) });
  const listings = r.data?.reduce((a, x) => a + x.listings, 0) || 0;
  const inStock = r.data?.reduce((a, x) => a + x.in_stock, 0) || 0;
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-hero-navy p-8 sm:p-10 min-h-[220px] [&>:not([aria-hidden])]:relative [&>:not([aria-hidden])]:z-10 text-white">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-24 hidden h-[420px] w-[420px] opacity-90 md:block"><NetworkGlobe dots={900} /></div>
        <p className="text-sm text-cyan-glow">Network analyst</p><h1 className="mt-1 text-3xl font-bold">Medicine availability intelligence</h1>
      </section>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Searches (30d)" value={t.data?.reduce((a, x) => a + x.searches, 0) ?? 0} icon={Search} loading={t.isLoading} />
        <StatCard label="Pharmacies reporting" value={r.data?.reduce((a, x) => a + x.pharmacies, 0) ?? 0} icon={Building2} tone="cyan" loading={r.isLoading} />
        <StatCard label="Listings in stock" value={listings ? `${Math.round((inStock / listings) * 100)}%` : "—"} icon={Activity} tone="green" loading={r.isLoading} />
        <StatCard label="Zero-result searches (14d)" value={s.data?.zero_result_searches ?? 0} icon={Radar} tone="red" loading={s.isLoading} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card title="Demand (30 days)" action={<Link href="/analyst/demand" className="text-sm font-semibold text-electric">Report</Link>}>{t.data ? <TrendChart data={t.data} x="date" series={[{ key: "searches", label: "Searches" }, { key: "reserved_units", label: "Units reserved" }]} /> : <Skeleton className="h-72" />}</Card>
        <Card title="Top shortage signals" action={<Link href="/analyst/shortages" className="text-sm font-semibold text-electric">All</Link>}>
          {s.data?.items.length ? <ol className="space-y-2">{s.data.items.slice(0, 8).map((i, k) => <li key={i.name} className="flex justify-between text-sm"><span>{k + 1}. {i.name}</span><strong>{i.shortage_index}</strong></li>)}</ol> : <p className="text-sm text-navy-900/60">No signals yet.</p>}
        </Card>
      </div>
    </div>
  );
}
