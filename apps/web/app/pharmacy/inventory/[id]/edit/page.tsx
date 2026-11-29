"use client";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { Skeleton } from "@/components/ui/feedback";
import { Checkbox, Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import type { InventoryItem } from "@/types/api";

export default function EditMedicine({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const toast = useToast();
  const q = useQuery({ queryKey: ["inv-item", id], queryFn: () => api<InventoryItem>(`/inventory/${id}`) });
  const [price, setPrice] = useState(""); const [thr, setThr] = useState(""); const [pub, setPub] = useState(true); const [busy, setBusy] = useState(false);
  useEffect(() => { if (q.data) { setPrice(String(q.data.price)); setThr(String(q.data.low_stock_threshold)); setPub(q.data.is_published); } }, [q.data]);
  if (!q.data) return <Skeleton className="h-64" />;
  const save = async () => {
    if (!(+price > 0)) { toast.error("Price must be greater than zero"); return; }
    setBusy(true);
    try { await api(`/inventory/${id}`, { method: "PATCH", body: { price: +price, low_stock_threshold: +thr || 0, is_published: pub } }); toast.success("Saved — price changes are logged"); router.push(`/pharmacy/inventory/${id}`); }
    catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Edit medicine listing" subtitle={`${q.data.medicine.brand_name} ${q.data.medicine.strength}`} />
      <Card className="max-w-xl space-y-4">
        <p className="text-sm text-navy-900/60">Catalog details (name, strength, ingredients) are managed by MediNet administrators. Quantities change only through batches and adjustments.</p>
        <Input label="Selling price per unit (Rs)" type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
        <Input label="Low-stock threshold" type="number" min={0} value={thr} onChange={(e) => setThr(e.target.value)} />
        <Checkbox label="Published to customers" checked={pub} onChange={(e) => setPub(e.target.checked)} />
        <div className="flex gap-3"><Button onClick={save} loading={busy}>Save</Button><Button variant="ghost" onClick={() => router.back()}>Cancel</Button></div>
      </Card>
    </>
  );
}
