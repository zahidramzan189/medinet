"use client";
import { Cross3D } from "@/components/three/Cross3D";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Boxes, CalendarClock, CheckCircle2, ClipboardList, Wallet } from "lucide-react";
import { LinkButton } from "@/components/ui/button";
import { Card, StatCard } from "@/components/ui/data";
import { SampleBadge, Skeleton } from "@/components/ui/feedback";
import { BarsChart, TrendChart } from "@/components/charts/Charts";
import { api } from "@/lib/api";
import { pkr, timeAgo, titleCase } from "@/lib/utils";
import type { Pharmacy } from "@/types/api";
import { PendingBanner } from "./PendingBanner";

type Dash = { pharmacy: Pharmacy; total_items: number; total_units: number; available_items: number; low_stock: number; out_of_stock: number; expiring_batches: number;
  inventory_value: number; reservations: Record<string, number>; inventory_trend: { date: string; in: number; out: number }[]; recent_activity: { id: number; medicine: string; change: number; reason: string; created_at: string }[] };

export default function PharmacyDashboard() {
  const d = useQuery({ queryKey: ["pharmacy-dash"], queryFn: () => api<Dash>("/pharmacies/me/dashboard") });
  const x = d.data;
  return (
    <div className="space-y-6">
      <PendingBanner />
      <section className="relative overflow-hidden rounded-3xl bg-hero-navy p-8 sm:p-10 min-h-[220px] [&>:not([aria-hidden])]:relative [&>:not([aria-hidden])]:z-10 text-white">
        <div aria-hidden className="pointer-events-none absolute -top-4 right-8 hidden md:block"><Cross3D size={130} /></div>
        <div className="relative z-10 max-w-xl">
          <p className="text-sm text-cyan-glow">Pharmacy dashboard</p>
          <h1 className="mt-1 flex items-center gap-2 text-3xl font-bold">{x?.pharmacy.name ?? "…"}{x?.pharmacy.is_sample_data && <SampleBadge />}</h1>
          <p className="mt-2 text-white/70">{x ? `${x.reservations.pending} pending request(s) · ${x.low_stock + x.out_of_stock} item(s) need restocking` : "Loading…"}</p>
          <div className="mt-5 flex flex-wrap gap-3"><LinkButton href="/pharmacy/reservations">Review requests</LinkButton><LinkButton href="/pharmacy/inventory/stock" variant="outlineLight">Quick stock update</LinkButton></div>
        </div>
      </section>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Total inventory" value={x?.total_items ?? 0} hint={`${x?.total_units ?? 0} units`} icon={Boxes} loading={d.isLoading} />
        <StatCard label="Available" value={x?.available_items ?? 0} icon={CheckCircle2} tone="green" loading={d.isLoading} />
        <StatCard label="Low / out" value={x ? `${x.low_stock} / ${x.out_of_stock}` : 0} icon={AlertTriangle} tone="amber" loading={d.isLoading} />
        <StatCard label="Expiring ≤60d" value={x?.expiring_batches ?? 0} hint="batches" icon={CalendarClock} tone="red" loading={d.isLoading} />
        <StatCard label="Pending requests" value={x?.reservations.pending ?? 0} icon={ClipboardList} tone="cyan" loading={d.isLoading} />
        <StatCard label="Stock value" value={x ? pkr(x.inventory_value) : 0} icon={Wallet} tone="navy" loading={d.isLoading} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card title="Inventory movement (30 days)">{x ? x.inventory_trend.length ? <TrendChart data={x.inventory_trend} x="date" series={[{ key: "in", label: "Units in" }, { key: "out", label: "Units out" }]} /> : <p className="text-sm text-navy-900/60">No stock movement yet.</p> : <Skeleton className="h-72" />}</Card>
        <Card title="Reservations by status">{x ? <BarsChart data={Object.entries(x.reservations).map(([k, v]) => ({ status: titleCase(k).replace("For Collection", ""), count: v }))} x="status" series={[{ key: "count", label: "Reservations" }]} /> : <Skeleton className="h-72" />}</Card>
      </div>
      <Card title="Recent stock activity" action={<Link href="/pharmacy/transactions" className="text-sm font-semibold text-electric">Full history</Link>}>
        {x?.recent_activity.length ? <ul className="divide-y divide-navy-900/5">{x.recent_activity.map((a) => (
          <li key={a.id} className="flex items-center justify-between py-2.5 text-sm"><span><strong>{a.medicine}</strong> · {titleCase(a.reason)}</span>
            <span className="flex items-center gap-4"><span className={a.change > 0 ? "font-semibold text-success" : "font-semibold text-danger"}>{a.change > 0 ? "+" : ""}{a.change}</span><span className="w-16 text-right text-xs text-navy-900/50">{timeAgo(a.created_at)}</span></span></li>
        ))}</ul> : <p className="text-sm text-navy-900/60">No activity yet. <Link href="/pharmacy/inventory/new" className="text-electric underline">Add your first medicine</Link>.</p>}
      </Card>
    </div>
  );
}
