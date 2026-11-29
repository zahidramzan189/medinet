"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { DataTable, PageHeader, StatCard, Tabs } from "@/components/ui/data";
import { Badge } from "@/components/ui/feedback";
import { CalendarClock, CalendarX, Calendar } from "lucide-react";
import { api } from "@/lib/api";
import { fmtDate } from "@/lib/utils";
import type { Batch } from "@/types/api";

type Row = { batch: Batch; inventory_id: number; medicine: string };

export default function Expiry() {
  const [days, setDays] = useState<"30" | "60" | "90" | "180">("60");
  const q = useQuery({ queryKey: ["alerts", days], queryFn: () => api<{ expiring: Row[] }>("/inventory/alerts", { query: { days } }) });
  const rows = q.data?.expiring || [];
  const expired = rows.filter((r) => r.batch.is_expired);
  return (
    <>
      <PageHeader title="Expiry management" subtitle="Expired batches are automatically excluded from sellable stock and zeroed by the nightly job. Remove them physically and record an 'Expired removal'." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Expired (still on record)" value={expired.length} icon={CalendarX} tone="red" loading={q.isLoading} />
        <StatCard label={`Expiring ≤ ${days} days`} value={rows.length - expired.length} icon={CalendarClock} tone="amber" loading={q.isLoading} />
        <StatCard label="Units at risk" value={rows.reduce((a, r) => a + r.batch.quantity, 0)} icon={Calendar} loading={q.isLoading} />
      </div>
      <Tabs value={days} onChange={setDays} tabs={[{ value: "30", label: "30 days" }, { value: "60", label: "60 days" }, { value: "90", label: "90 days" }, { value: "180", label: "180 days" }]} />
      <DataTable rows={rows} loading={q.isLoading} error={q.error} rowKey={(r) => r.batch.id} empty={{ title: "Nothing expiring in this window" }} columns={[
        { key: "m", header: "Medicine", cell: (r) => <Link className="font-semibold hover:text-electric" href={`/pharmacy/inventory/${r.inventory_id}`}>{r.medicine}</Link> },
        { key: "b", header: "Batch", cell: (r) => <span className="font-mono">{r.batch.batch_number}</span> },
        { key: "q", header: "Units", cell: (r) => r.batch.quantity },
        { key: "e", header: "Expiry", cell: (r) => fmtDate(r.batch.expiry_date) },
        { key: "d", header: "Status", cell: (r) => r.batch.is_expired ? <Badge tone="red">Expired</Badge> : <Badge tone={(r.batch.days_to_expiry ?? 0) <= 30 ? "red" : "amber"}>{r.batch.days_to_expiry} days left</Badge> },
        { key: "a", header: "", cell: (r) => <Link href={`/pharmacy/inventory/${r.inventory_id}`} className="text-sm font-semibold text-electric">Adjust →</Link> },
      ]} />
    </>
  );
}
