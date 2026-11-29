"use client";
import { NetworkGlobe } from "@/components/fx/NetworkGlobe";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Building2, CalendarClock, ClipboardCheck, ClipboardList, Network, Pill, Users } from "lucide-react";
import { Card, StatCard } from "@/components/ui/data";
import { Skeleton } from "@/components/ui/feedback";
import { TrendChart } from "@/components/charts/Charts";
import { api } from "@/lib/api";
import { timeAgo, titleCase } from "@/lib/utils";
import type { AuditLog } from "@/types/api";

type Dash = { total_users: number; users_by_role: Record<string, number>; total_pharmacies: number; pending_approvals: number; total_medicines: number; total_reservations: number;
  network_availability: number | null; low_stock_alerts: number; expiry_alerts: number; recent_activity: AuditLog[] };

export default function AdminDashboard() {
  const d = useQuery({ queryKey: ["admin-dash"], queryFn: () => api<Dash>("/admin/dashboard") });
  const trend = useQuery({ queryKey: ["demand-trends", 30], queryFn: () => api<{ date: string; searches: number; reserved_units: number }[]>("/analytics/demand-trends", { query: { days: 30 } }) });
  const x = d.data;
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-hero-navy p-8 sm:p-10 min-h-[220px] [&>:not([aria-hidden])]:relative [&>:not([aria-hidden])]:z-10 text-white">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-24 hidden h-[420px] w-[420px] opacity-90 md:block"><NetworkGlobe dots={900} /></div>
        <p className="text-sm text-cyan-glow">Super administrator</p>
        <h1 className="mt-1 text-3xl font-bold">Network overview</h1>
        <p className="mt-2 max-w-lg text-white/70">{x ? `${x.pending_approvals} pharmacy approval(s) waiting · ${x.low_stock_alerts} low-stock listings · ${x.expiry_alerts} batches expiring soon` : "Loading…"}</p>
      </section>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Registered users" value={x?.total_users ?? 0} icon={Users} loading={d.isLoading} hint={x ? Object.entries(x.users_by_role).map(([k, v]) => `${v} ${k}`).join(" · ") : ""} />
        <StatCard label="Pharmacies" value={x?.total_pharmacies ?? 0} icon={Building2} tone="cyan" loading={d.isLoading} />
        <StatCard label="Medicines in catalog" value={x?.total_medicines ?? 0} icon={Pill} tone="green" loading={d.isLoading} />
        <StatCard label="Reservations" value={x?.total_reservations ?? 0} icon={ClipboardList} tone="navy" loading={d.isLoading} />
        <Link href="/admin/pharmacies/approvals"><StatCard label="Pending approvals" value={x?.pending_approvals ?? 0} icon={ClipboardCheck} tone="amber" loading={d.isLoading} /></Link>
        <StatCard label="Network availability" value={x?.network_availability != null ? `${Math.round(x.network_availability * 100)}%` : "—"} hint="published listings in stock" icon={Network} tone="green" loading={d.isLoading} />
        <Link href="/admin/inventory"><StatCard label="Low-stock alerts" value={x?.low_stock_alerts ?? 0} icon={AlertTriangle} tone="red" loading={d.isLoading} /></Link>
        <StatCard label="Expiry alerts (60d)" value={x?.expiry_alerts ?? 0} icon={CalendarClock} tone="amber" loading={d.isLoading} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card title="Medicine demand trend (30 days)" action={<Link href="/admin/demand" className="text-sm font-semibold text-electric">Details</Link>}>
          {trend.data ? <TrendChart data={trend.data} x="date" series={[{ key: "searches", label: "Searches" }, { key: "reserved_units", label: "Units reserved" }]} /> : <Skeleton className="h-72" />}
        </Card>
        <Card title="Recent system activity" action={<Link href="/admin/audit-logs" className="text-sm font-semibold text-electric">Audit log</Link>}>
          {x?.recent_activity.length ? <ul className="space-y-3">{x.recent_activity.map((a) => (
            <li key={a.id} className="flex justify-between gap-3 text-sm"><span><strong>{titleCase(a.action.replace(".", " · "))}</strong> <span className="text-navy-900/50">{a.entity_type} #{a.entity_id}</span></span><span className="shrink-0 text-xs text-navy-900/50">{timeAgo(a.created_at)}</span></li>
          ))}</ul> : <p className="text-sm text-navy-900/60">No activity yet.</p>}
        </Card>
      </div>
    </div>
  );
}
