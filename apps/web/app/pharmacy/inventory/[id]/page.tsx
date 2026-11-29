"use client";
import { use } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { LinkButton } from "@/components/ui/button";
import { Card, DataTable, PageHeader } from "@/components/ui/data";
import { Badge, ErrorState, Skeleton, StatusBadge } from "@/components/ui/feedback";
import { AddBatchForm, AdjustForm } from "@/features/inventory/forms";
import { api } from "@/lib/api";
import { fmtDate, fmtDateTime, pkr, titleCase } from "@/lib/utils";
import type { InventoryItem, Page, StockTransaction } from "@/types/api";

export default function InventoryItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["inv-item", id], queryFn: () => api<InventoryItem>(`/inventory/${id}`) });
  const tx = useQuery({ queryKey: ["inv-tx", id], queryFn: () => api<Page<StockTransaction>>("/inventory/transactions", { query: { inventory_id: id, page_size: 20 } }) });
  const done = (i: InventoryItem) => { qc.setQueryData(["inv-item", id], i); tx.refetch(); qc.invalidateQueries({ queryKey: ["inventory"] }); };
  if (q.error) return <ErrorState error={q.error} />;
  if (!q.data) return <Skeleton className="h-96" />;
  const it = q.data;
  return (
    <>
      <PageHeader title={`${it.medicine.brand_name} ${it.medicine.strength}`} subtitle={`${it.medicine.generic_name} · ${it.medicine.manufacturer.name}`} actions={<LinkButton variant="secondary" href={`/pharmacy/inventory/${it.id}/edit`}><Pencil className="h-4 w-4" />Edit price & listing</LinkButton>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-5">
        {[["On hand", it.quantity_on_hand], ["Reserved", it.reserved_quantity], ["Available", it.available_quantity], ["Price", pkr(it.price)], ["Threshold", it.low_stock_threshold]].map(([l, v]) => (
          <div key={l as string} className="card p-4"><p className="text-xs text-navy-900/60">{l}</p><p className="font-display text-2xl font-bold">{v}</p></div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card title="Batches" action={<StatusBadge status={it.stock_status} />}>
          <DataTable rows={it.batches} rowKey={(b) => b.id} empty={{ title: "No batches" }} columns={[
            { key: "n", header: "Batch", cell: (b) => <span className="font-mono">{b.batch_number}</span> },
            { key: "q", header: "Qty", cell: (b) => b.quantity },
            { key: "m", header: "Mfg", cell: (b) => fmtDate(b.manufacture_date) },
            { key: "e", header: "Expiry", cell: (b) => <span className={b.is_expired ? "text-danger" : (b.days_to_expiry ?? 999) <= 60 ? "text-amber-600" : ""}>{fmtDate(b.expiry_date)}</span> },
            { key: "s", header: "", cell: (b) => b.is_expired ? <Badge tone="red">Expired — excluded</Badge> : (b.days_to_expiry ?? 999) <= 60 ? <Badge tone="amber">{b.days_to_expiry}d left</Badge> : null },
            { key: "sup", header: "Supplier", cell: (b) => b.supplier || "—" },
          ]} />
        </Card>
        <div className="space-y-6">
          <Card title="Adjust stock"><AdjustForm item={it} batches={it.batches} onDone={done} /></Card>
          <Card title="Receive new batch"><AddBatchForm inventoryId={it.id} onDone={done} /></Card>
        </div>
      </div>
      <Card title="Stock ledger" className="mt-6">
        <DataTable rows={tx.data?.items} loading={tx.isLoading} rowKey={(t) => t.id} columns={[
          { key: "t", header: "When", cell: (t) => fmtDateTime(t.created_at) },
          { key: "r", header: "Reason", cell: (t) => titleCase(t.reason) },
          { key: "c", header: "Change", cell: (t) => <span className={t.change > 0 ? "text-success" : "text-danger"}>{t.change > 0 ? "+" : ""}{t.change}</span> },
          { key: "pn", header: "Before → after", cell: (t) => `${t.previous_quantity} → ${t.new_quantity}` },
          { key: "u", header: "By", cell: (t) => t.user_name },
          { key: "n", header: "Note", cell: (t) => <span className="text-xs">{t.note}</span> },
        ]} />
      </Card>
    </>
  );
}
