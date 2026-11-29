"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, PageHeader } from "@/components/ui/data";
import { EmptyState, Skeleton, StatusBadge } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { AdjustForm } from "@/features/inventory/forms";
import { cn } from "@/lib/utils";
import { useAllInventory } from "../../usePharmacy";

export default function StockManagement() {
  const inv = useAllInventory();
  const qc = useQueryClient();
  const [sel, setSel] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const items = (inv.data?.items || []).filter((i) => !q || `${i.medicine.brand_name} ${i.medicine.generic_name}`.toLowerCase().includes(q.toLowerCase()));
  const item = inv.data?.items.find((i) => i.id === sel);
  return (
    <>
      <PageHeader title="Stock management" subtitle="Quick counter updates: record sales, damages, returns and count corrections." />
      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        <Card>
          <Input aria-label="Filter" placeholder="Filter medicines…" value={q} onChange={(e) => setQ(e.target.value)} />
          {inv.isLoading ? <Skeleton className="mt-4 h-72" /> : items.length === 0 ? <EmptyState title="No items" /> : (
            <ul className="mt-4 max-h-[560px] divide-y divide-navy-900/5 overflow-y-auto">
              {items.map((i) => (
                <li key={i.id}><button onClick={() => setSel(i.id)} className={cn("flex w-full items-center justify-between px-3 py-3 text-left text-sm hover:bg-ice-50", sel === i.id && "bg-electric-100/40")}>
                  <span><strong>{i.medicine.brand_name} {i.medicine.strength}</strong><span className="block text-xs text-navy-900/50">{i.available_quantity} available · {i.reserved_quantity} reserved</span></span>
                  <StatusBadge status={i.stock_status} />
                </button></li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={item ? `${item.medicine.brand_name} ${item.medicine.strength}` : "Select an item"} className="h-fit">
          {item ? <AdjustForm key={item.id} item={item} batches={item.batches} onDone={() => qc.invalidateQueries({ queryKey: ["inventory-all"] })} /> : <p className="text-sm text-navy-900/60">Pick a medicine on the left to update its stock.</p>}
        </Card>
      </div>
    </>
  );
}
