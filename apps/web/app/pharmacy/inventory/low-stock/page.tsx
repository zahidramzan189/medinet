"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { DataTable, PageHeader } from "@/components/ui/data";
import { StatusBadge } from "@/components/ui/feedback";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/utils";
import type { InventoryItem } from "@/types/api";

export default function LowStock() {
  const q = useQuery({ queryKey: ["alerts", "low"], queryFn: () => api<{ low_stock: InventoryItem[] }>("/inventory/alerts") });
  const rows = (q.data?.low_stock || []).sort((a, b) => a.available_quantity - b.available_quantity);
  return (
    <>
      <PageHeader title="Low stock alerts" subtitle="Items at or below their low-stock threshold. A daily notification summarises these." />
      <DataTable rows={rows} loading={q.isLoading} error={q.error} rowKey={(r) => r.id} empty={{ title: "All stocked up", body: "No items are below their thresholds." }} columns={[
        { key: "m", header: "Medicine", cell: (r) => <Link className="font-semibold hover:text-electric" href={`/pharmacy/inventory/${r.id}`}>{r.medicine.brand_name} {r.medicine.strength}</Link> },
        { key: "a", header: "Available", cell: (r) => <strong>{r.available_quantity}</strong> },
        { key: "r", header: "Reserved", cell: (r) => r.reserved_quantity },
        { key: "t", header: "Threshold", cell: (r) => r.low_stock_threshold },
        { key: "s", header: "Status", cell: (r) => <StatusBadge status={r.stock_status} /> },
        { key: "u", header: "Last update", cell: (r) => timeAgo(r.last_stock_update_at) },
        { key: "x", header: "", cell: (r) => <Link href={`/pharmacy/inventory/${r.id}`} className="text-sm font-semibold text-electric">Receive batch →</Link> },
      ]} />
    </>
  );
}
