"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { LinkButton } from "@/components/ui/button";
import { DataTable, PageHeader, Pagination, Tabs } from "@/components/ui/data";
import { Badge, StatusBadge } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { api } from "@/lib/api";
import { fmtDate, pkr, timeAgo } from "@/lib/utils";
import type { InventoryItem, Page } from "@/types/api";
import { PendingBanner } from "../PendingBanner";

type S = "" | "in_stock" | "low_stock" | "out_of_stock" | "expiring";

export default function Inventory() {
  const [status, setStatus] = useState<S>("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const router = useRouter();
  const inv = useQuery({ queryKey: ["inventory", status, q, page], queryFn: () => api<Page<InventoryItem>>("/inventory", { query: { status, q, page } }) });
  return (
    <>
      <PendingBanner />
      <PageHeader title="Inventory" subtitle="Quantities exclude expired batches. Available = on hand − reserved." actions={<LinkButton href="/pharmacy/inventory/new"><Plus className="h-4 w-4" />Add medicine</LinkButton>} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Tabs value={status} onChange={(s) => { setStatus(s); setPage(1); }} tabs={[{ value: "", label: "All" }, { value: "in_stock", label: "In stock" }, { value: "low_stock", label: "Low" }, { value: "out_of_stock", label: "Out" }, { value: "expiring", label: "Expiring" }]} />
        <Input aria-label="Search inventory" placeholder="Search medicine…" className="h-10 w-64" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      </div>
      <DataTable rows={inv.data?.items} loading={inv.isLoading} error={inv.error} retry={inv.refetch} rowKey={(r) => r.id} onRowClick={(r) => router.push(`/pharmacy/inventory/${r.id}`)}
        empty={{ title: "No items", body: "Add medicines from the verified catalog.", action: <LinkButton href="/pharmacy/inventory/new">Add medicine</LinkButton> }} columns={[
          { key: "m", header: "Medicine", cell: (r) => <><p className="font-semibold">{r.medicine.brand_name} {r.medicine.strength}</p><p className="text-xs text-navy-900/50">{r.medicine.generic_name} · {r.medicine.dosage_form}</p></> },
          { key: "oh", header: "On hand", cell: (r) => r.quantity_on_hand },
          { key: "rs", header: "Reserved", cell: (r) => r.reserved_quantity },
          { key: "av", header: "Available", cell: (r) => <strong>{r.available_quantity}</strong> },
          { key: "st", header: "Status", cell: (r) => <StatusBadge status={r.stock_status} /> },
          { key: "pr", header: "Price", cell: (r) => pkr(r.price) },
          { key: "ex", header: "Next expiry", cell: (r) => fmtDate(r.nearest_expiry) },
          { key: "pub", header: "Listing", cell: (r) => r.is_published ? <Badge tone="green">Published</Badge> : <Badge>Hidden</Badge> },
          { key: "up", header: "Updated", cell: (r) => <span className="text-xs text-navy-900/50">{timeAgo(r.last_stock_update_at)}</span> },
        ]} />
      {inv.data && <Pagination page={page} pageSize={inv.data.page_size} total={inv.data.total} onChange={setPage} />}
    </>
  );
}
