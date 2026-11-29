"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, PageHeader, Pagination, Tabs } from "@/components/ui/data";
import { StatusBadge } from "@/components/ui/feedback";
import { api } from "@/lib/api";
import { fmtDate, pkr, timeAgo } from "@/lib/utils";
import type { InventoryItem, Page } from "@/types/api";

export default function InventoryMonitor() {
  const [status, setStatus] = useState(""); const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["admin-inv", status, page], queryFn: () => api<Page<InventoryItem>>("/admin/inventory", { query: { status, page } }) });
  return (
    <>
      <PageHeader title="Inventory monitoring" subtitle="Read-only view of listings across all pharmacies, most recently updated first." />
      <Tabs value={status} onChange={(s) => { setStatus(s); setPage(1); }} tabs={[{ value: "", label: "All" }, { value: "low_stock", label: "Low / out of stock" }]} />
      <DataTable rows={q.data?.items} loading={q.isLoading} error={q.error} rowKey={(r) => r.id} columns={[
        { key: "m", header: "Medicine", cell: (r) => <strong>{r.medicine.brand_name} {r.medicine.strength}</strong> }, { key: "p", header: "Pharmacy", cell: (r) => `#${r.pharmacy_id}` },
        { key: "a", header: "Available", cell: (r) => r.available_quantity }, { key: "r", header: "Reserved", cell: (r) => r.reserved_quantity },
        { key: "s", header: "Status", cell: (r) => <StatusBadge status={r.stock_status} /> }, { key: "pr", header: "Price", cell: (r) => pkr(r.price) },
        { key: "e", header: "Next expiry", cell: (r) => fmtDate(r.nearest_expiry) }, { key: "u", header: "Updated", cell: (r) => timeAgo(r.last_stock_update_at) },
      ]} />
      {q.data && <Pagination page={page} pageSize={q.data.page_size} total={q.data.total} onChange={setPage} />}
    </>
  );
}
