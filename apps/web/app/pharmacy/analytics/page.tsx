"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, PageHeader, StatCard, Tabs } from "@/components/ui/data";
import { Skeleton } from "@/components/ui/feedback";
import { BarsChart, TrendChart } from "@/components/charts/Charts";
import { BadgePercent, Wallet } from "lucide-react";
import { api } from "@/lib/api";
import { pkr, titleCase } from "@/lib/utils";

type A = { stock_movement: Record<string, number | string>[]; top_collected: { name: string; units: number; value: number }[]; reservation_status: Record<string, number>; acceptance_rate: number | null; collected_value: number };

export default function PharmacyAnalytics() {
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const q = useQuery({ queryKey: ["ph-analytics", days], queryFn: () => api<A>("/analytics/pharmacy", { query: { days } }) });
  const d = q.data;
  const movementKeys = d ? Array.from(new Set<string>(d.stock_movement.flatMap((r) => Object.keys(r).filter((k) => k !== "date")))) : [];
  return (
    <>
      <PageHeader title="Pharmacy analytics" actions={<Tabs value={days} onChange={setDays} tabs={[{ value: "7", label: "7d" }, { value: "30", label: "30d" }, { value: "90", label: "90d" }]} />} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <StatCard label="Acceptance rate" value={d?.acceptance_rate != null ? `${Math.round(d.acceptance_rate * 100)}%` : "—"} icon={BadgePercent} loading={q.isLoading} />
        <StatCard label="Value collected via MediNet" value={d ? pkr(d.collected_value) : "—"} icon={Wallet} tone="green" loading={q.isLoading} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Stock movement by reason">{d ? d.stock_movement.length ? <TrendChart area={false} data={d.stock_movement} x="date" series={movementKeys.map((k) => ({ key: k, label: titleCase(k) }))} /> : <p className="text-sm text-navy-900/60">No movement in this period.</p> : <Skeleton className="h-72" />}</Card>
        <Card title="Top collected medicines">{d ? d.top_collected.length ? <BarsChart horizontal data={d.top_collected} x="name" series={[{ key: "units", label: "Units" }]} /> : <p className="text-sm text-navy-900/60">No collections yet.</p> : <Skeleton className="h-72" />}</Card>
        <Card title="Reservation outcomes">{d ? <BarsChart data={Object.entries(d.reservation_status).map(([k, v]) => ({ s: titleCase(k), n: v }))} x="s" series={[{ key: "n", label: "Reservations" }]} /> : <Skeleton className="h-72" />}</Card>
      </div>
    </>
  );
}
